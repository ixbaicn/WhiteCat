import { describe, expect, it } from 'vitest'
import {
  branchDefault,
  expandSchema,
  getChoices,
  getFallback,
  normalizeSchema,
  validate,
  validateLoose,
} from '../src/lib/schema'
import type { SchemaJSON } from '../src/lib/types'

const object = (dict: Record<string, SchemaJSON>, meta: Record<string, any> = {}): SchemaJSON => ({
  type: 'object',
  meta,
  dict,
})

const constUnion = (values: string[]): SchemaJSON => ({
  type: 'union',
  meta: {},
  list: values.map((value) => ({ type: 'const', meta: {}, value })),
})

describe('schema helpers', () => {
  it('expands schemastery reference graphs (uid/refs wire format)', () => {
    const graph = {
      uid: 463,
      refs: {
        '455': { type: 'object', meta: { default: {} }, dict: {} },
        '461': {
          type: 'number',
          meta: { step: 1, min: 0, role: 'ms', description: '性能数据推送的时间间隔。', default: 5000 },
        },
        '462': { type: 'object', meta: { default: {} }, dict: { tickInterval: 461 } },
        '463': { type: 'intersect', meta: {}, list: [455, 462] },
      },
    }
    const expanded = expandSchema(graph)!
    expect(expanded.type).toBe('intersect')
    expect(expanded.list).toHaveLength(2)
    expect(expanded.list![1].dict!.tickInterval.meta.description).toBe('性能数据推送的时间间隔。')
    expect(validate(expanded, { tickInterval: 1000 })).toBeNull()
    expect(validate(expanded, { tickInterval: -1 })).toContain('不能小于')
  })

  it('unwraps transform wrappers while keeping outer meta', () => {
    const schema: SchemaJSON = {
      type: 'transform',
      meta: { description: 'outer' },
      inner: { type: 'string', meta: { default: 'x' } },
    }
    const normalized = normalizeSchema(schema)!
    expect(normalized.type).toBe('string')
    expect(normalized.meta.description).toBe('outer')
    expect(normalized.meta.default).toBe('x')
  })

  it('extracts union choices and drops hidden entries', () => {
    const schema: SchemaJSON = {
      type: 'union',
      meta: {},
      list: [
        { type: 'const', meta: {}, value: 'a' },
        { type: 'const', meta: { hidden: true }, value: 'b' },
      ],
    }
    expect(getChoices(schema)).toHaveLength(1)
  })

  it('uses defaults and infers fallbacks', () => {
    expect(getFallback({ type: 'string', meta: { default: 'hello' } }, true)).toBe('hello')
    expect(getFallback({ type: 'string', meta: {} }, true)).toBe('')
    expect(getFallback({ type: 'number', meta: {} }, true)).toBe(0)
    expect(getFallback({ type: 'object', meta: {}, dict: {} }, true)).toEqual({})
    expect(getFallback({ type: 'string', meta: {} }, false)).toBeUndefined()
  })

  it('validates required, min/max and regexp constraints', () => {
    const schema = object({
      name: { type: 'string', meta: { required: true } },
      age: { type: 'number', meta: { min: 0, max: 120 } },
      code: { type: 'string', meta: { pattern: { source: '^[a-z]+$' } } },
    })
    expect(validate(schema, { name: 'ok', age: 10, code: 'abc' })).toBeNull()
    expect(validate(schema, { age: 10 })).toContain('name')
    expect(validate(schema, { name: 'ok', age: 200 })).toContain('120')
    expect(validate(schema, { name: 'ok', code: 'ABC' })).toContain('不匹配')
  })

  it('validates const unions', () => {
    const schema: SchemaJSON = object({
      level: constUnion(['debug', 'info']),
    })
    expect(validate(schema, { level: 'info' })).toBeNull()
    expect(validate(schema, { level: 'trace' })).not.toBeNull()
  })

  it('builds sensible defaults for union branches', () => {
    expect(branchDefault(constUnion(['a', 'b']))).toBeUndefined()
    expect(branchDefault({ type: 'const', meta: {}, value: 'a' })).toBe('a')
    const obj = object({ retries: { type: 'number', meta: { default: 3 } } })
    expect(branchDefault(obj)).toEqual({ retries: 3 })
  })

  it('probes object branches leniently', () => {
    const branch = object({
      enabled: { type: 'const', meta: {}, value: true },
      username: { type: 'string', meta: { default: 'admin' } },
    })
    expect(validateLoose(branch, { enabled: true })).toBe(true)
    expect(validateLoose(branch, { enabled: false })).toBe(false)
  })
})
