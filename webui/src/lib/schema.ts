import type { SchemaJSON } from './types'

export function cloneJSON<T>(value: T): T {
  if (value === undefined) return value
  return JSON.parse(JSON.stringify(value))
}

export function getMeta(schema?: SchemaJSON): Record<string, any> {
  return schema?.meta ?? {}
}

export function localizeText(value: any, locale: string): string {
  if (value == null) return ''
  if (typeof value === 'string') return value
  if (typeof value !== 'object') return String(value)
  for (const key of [locale, 'zh-CN', 'zh', 'en-US', 'en', '']) {
    if (typeof value[key] === 'string' && value[key]) return value[key]
  }
  const first = Object.values(value).find((item) => typeof item === 'string')
  return (first as string) || ''
}

/**
 * Expand schemastery's reference-based JSON (`{ uid, refs }`) into a plain tree.
 *
 * Since schemastery 3.18 the backend serialises schemas with shared references to
 * keep payloads small: child nodes are stored once in `refs` and referenced by a
 * numeric uid. Older consoles emit plain nested JSON, so both shapes are
 * supported here. This keeps the form renderer independent of the wire format.
 */
export function expandSchema(input: any): SchemaJSON | undefined {
  if (input == null || typeof input !== 'object') return undefined

  if (typeof input.uid === 'number' && input.refs && typeof input.refs === 'object') {
    const refs: Record<string, any> = input.refs
    const cache = new Map<number, SchemaJSON>()

    const lift = (value: any): SchemaJSON | undefined => {
      if (typeof value === 'number') return resolve(value)
      return expandSchema(value)
    }

    const resolve = (uid: number): SchemaJSON | undefined => {
      const cached = cache.get(uid)
      if (cached) return cached
      const raw = refs[uid] ?? refs[String(uid)]
      if (!raw || typeof raw !== 'object') return undefined
      const node: SchemaJSON = { ...raw, meta: { ...(raw.meta ?? {}) } }
      // Store before descending so recursive schemas terminate.
      cache.set(uid, node)
      if (node.dict) {
        node.dict = Object.fromEntries(
          Object.entries(node.dict).map(([key, value]) => [key, lift(value)]),
        ) as Record<string, SchemaJSON>
      }
      if ('inner' in node && node.inner !== undefined) node.inner = lift(node.inner)
      if (Array.isArray(node.list)) node.list = node.list.map((item) => lift(item)).filter(Boolean) as SchemaJSON[]
      return node
    }

    return resolve(input.uid)
  }

  const node: SchemaJSON = { ...input, meta: { ...(input.meta ?? {}) } }
  if (node.dict) {
    node.dict = Object.fromEntries(
      Object.entries(node.dict).map(([key, value]) => [key, expandSchema(value)]),
    ) as Record<string, SchemaJSON>
  }
  if (node.inner !== undefined) node.inner = expandSchema(node.inner)
  if (Array.isArray(node.list)) node.list = node.list.map((item) => expandSchema(item)).filter(Boolean) as SchemaJSON[]
  return node
}

/** Normalise a schema node: expand refs, then unwrap `transform` wrappers. */
export function normalizeSchema(schema?: SchemaJSON): SchemaJSON | undefined {
  const expanded = expandSchema(schema)
  if (!expanded) return undefined
  let current = expanded
  let depth = 0
  while (current?.type === 'transform' && current.inner && depth < 10) {
    current = { ...current.inner, meta: { ...current.inner.meta, ...current.meta } }
    depth += 1
  }
  return current
}

export function isPrimitive(schema?: SchemaJSON): boolean {
  return !!schema && ['string', 'number', 'boolean', 'const'].includes(schema.type)
}

export function isDynamic(schema?: SchemaJSON): boolean {
  return !!schema && ['function', 'is'].includes(schema.type)
}

/** Union choices, mirroring schemastery-vue's `getChoices`. */
export function getChoices(schema?: SchemaJSON): SchemaJSON[] {
  const node = normalizeSchema(schema)
  if (!node || node.type !== 'union') return []
  const list = node.list ?? []
  const inner: SchemaJSON[] = []
  const choices = list.filter((item) => {
    if (item.meta?.hidden) return false
    if (item.type === 'transform') {
      if (item.inner) inner.push(item.inner)
      return false
    }
    if (['function', 'is'].includes(item.type)) return false
    return true
  })
  return choices.length ? choices : inner
}

export function isConstUnion(schema?: SchemaJSON): boolean {
  const choices = getChoices(schema)
  return choices.length > 0 && choices.every((item) => item.type === 'const')
}

function inferFallback(schema: SchemaJSON): any {
  switch (schema.type) {
    case 'string':
      return ''
    case 'number':
      return 0
    case 'boolean':
      return false
    case 'dict':
    case 'object':
    case 'intersect':
      return {}
    case 'array':
    case 'tuple':
      return []
    case 'bitset':
      return 0
    default:
      return undefined
  }
}

export function getFallback(input: SchemaJSON, required = false): any {
  const schema = normalizeSchema(input)
  if (!schema) return undefined
  if (schema.type === 'union') {
    const choices = getChoices(schema)
    if (choices.length === 1) return undefined
  }
  const meta = getMeta(schema)
  if (meta.default !== undefined) return cloneJSON(meta.default)
  if (required) return inferFallback(schema)
  return undefined
}

export function isNullable(value: any): boolean {
  return value === undefined || value === null
}

/** Minimal recursive validation: catches the mistakes the UI can prevent. */
export function validate(input: SchemaJSON | undefined, value: any): string | null {
  const schema = normalizeSchema(input)
  if (!schema) return null
  const meta = getMeta(schema)
  if (isNullable(value) || (meta.default === undefined && value === '')) {
    if (meta.required && meta.default === undefined) return '该项为必填项'
    return null
  }
  switch (schema.type) {
    case 'string':
      if (typeof value !== 'string') return '应为字符串'
      if (meta.pattern) {
        try {
          const regexp = new RegExp(meta.pattern.source, meta.pattern.flags)
          if (!regexp.test(value)) return `不匹配规则 ${regexp}`
        } catch {}
      }
      break
    case 'number':
      if (typeof value !== 'number' || Number.isNaN(value)) return '应为数字'
      if (meta.min !== undefined && value < meta.min) return `不能小于 ${meta.min}`
      if (meta.max !== undefined && value > meta.max) return `不能大于 ${meta.max}`
      break
    case 'boolean':
      if (typeof value !== 'boolean') return '应为布尔值'
      break
    case 'object':
    case 'intersect':
      for (const [key, inner] of Object.entries(schema.dict ?? {})) {
        const error = validate(inner, value?.[key])
        if (error) return `${key}: ${error}`
      }
      for (const inner of schema.list ?? []) {
        const error = validate(inner, value)
        if (error) return error
      }
      break
    case 'dict':
      if (typeof value !== 'object' || Array.isArray(value)) return '应为对象'
      for (const key of Object.keys(value)) {
        const error = validate(schema.inner, value[key])
        if (error) return `${key}: ${error}`
      }
      break
    case 'array':
      if (!Array.isArray(value)) return '应为数组'
      if (meta.min !== undefined && value.length < meta.min) return `至少需要 ${meta.min} 项`
      if (meta.max !== undefined && value.length > meta.max) return `最多 ${meta.max} 项`
      for (let i = 0; i < value.length; i += 1) {
        const error = validate(schema.inner, value[i])
        if (error) return `[${i}]: ${error}`
      }
      break
    case 'tuple':
      if (!Array.isArray(value)) return '应为数组'
      for (let i = 0; i < (schema.list?.length ?? 0); i += 1) {
        const error = validate(schema.list![i], value[i])
        if (error) return `[${i}]: ${error}`
      }
      break
    case 'union': {
      const choices = getChoices(schema)
      if (!choices.length) return null
      const matches = choices.some((choice) => {
        if (choice.type === 'const') return value === choice.value
        return validate(choice, value) === null
      })
      if (!matches) return '不满足任一可选类型'
      break
    }
  }
  return null
}

export function isChanged(schema: SchemaJSON | undefined, value: any, initial: any): boolean {
  return JSON.stringify(value) !== JSON.stringify(initial)
}

export function schemaDefaultText(schema?: SchemaJSON): string {
  const meta = getMeta(schema)
  if (meta.default === undefined) return ''
  return typeof meta.default === 'string' ? meta.default : JSON.stringify(meta.default)
}

export function schemaHasContent(schema: SchemaJSON | undefined): boolean {
  if (!schema) return false
  return schema.type !== 'const'
}

/** Best-effort value for a union branch, used when switching branch. */
export function branchDefault(schema?: SchemaJSON): any {
  if (!schema) return undefined
  const node = normalizeSchema(schema)
  if (!node) return undefined
  const meta = getMeta(node)
  if (meta.default !== undefined) return cloneJSON(meta.default)
  switch (node.type) {
    case 'const':
      return node.value
    case 'object': {
      const result: Record<string, any> = {}
      for (const [key, child] of Object.entries(node.dict ?? {})) {
        const value = branchDefault(child)
        if (value !== undefined) result[key] = value
      }
      return Object.keys(result).length ? result : undefined
    }
    case 'intersect': {
      let result: any = {}
      for (const child of node.list ?? []) {
        const value = branchDefault(child)
        if (value && typeof value === 'object') result = { ...result, ...value }
        else if (value !== undefined) result = value
      }
      return result
    }
    case 'dict':
    case 'array':
    case 'tuple':
      return meta.default !== undefined ? cloneJSON(meta.default) : undefined
    case 'string':
      return meta.required ? '' : undefined
    case 'number':
      return meta.required ? 0 : undefined
    case 'boolean':
      return meta.required ? false : undefined
    default:
      return undefined
  }
}

/** Lenient branch probe used by the union select. */
export function validateLoose(schema: SchemaJSON | undefined, value: any): boolean {
  if (!schema) return false
  const node = normalizeSchema(schema)
  if (!node) return false
  if (isNullable(value)) return true
  if (node.type === 'const') return value === node.value
  if (node.type === 'object') {
    if (typeof value !== 'object' || Array.isArray(value)) return false
    for (const [key, child] of Object.entries(node.dict ?? {})) {
      const meta = getMeta(child)
      if (value[key] === undefined && meta.default === undefined && meta.required) return false
      if (value[key] !== undefined && !validateLoose(child, value[key])) return false
    }
    return true
  }
  if (node.type === 'string') return typeof value === 'string'
  if (node.type === 'number') return typeof value === 'number'
  if (node.type === 'boolean') return typeof value === 'boolean'
  if (node.type === 'union') {
    const choices = getChoices(node)
    return choices.some((choice) => validateLoose(choice, value))
  }
  return true
}
