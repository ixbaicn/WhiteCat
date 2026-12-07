import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Checkbox, Input, Switch, TextArea } from '@heroui/react'
import { Plus, RotateCcw, Trash2, ArrowUp, ArrowDown, AlertCircle } from 'lucide-react'
import type { SchemaJSON } from '../lib/types'
import {
  branchDefault,
  getChoices,
  getMeta,
  isConstUnion,
  isNullable,
  localizeText,
  normalizeSchema,
  cloneJSON,
  validateLoose,
} from '../lib/schema'
import { useI18n } from '../lib/i18n'
import { cn } from '../lib/utils'

interface SchemaFieldProps {
  schema?: SchemaJSON
  value: any
  initial?: any
  onChange(value: any): void
  name?: string
  path?: string
  disabled?: boolean
  /** Hide the label row (used by list/dict entries). */
  hideLabel?: boolean
  depth?: number
}

function same(a: any, b: any): boolean {
  if (a === b) return true
  try {
    return JSON.stringify(a) === JSON.stringify(b)
  } catch {
    return false
  }
}

function NativeSelect({
  value,
  onChange,
  options,
  disabled,
  className,
}: {
  value: string
  onChange(value: string): void
  options: Array<{ value: string; label: string; disabled?: boolean }>
  disabled?: boolean
  className?: string
}) {
  return (
    <select
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      className={cn(
        'h-9 w-full min-w-0 rounded-xl border border-border bg-field px-3 text-sm text-foreground outline-none transition-colors',
        'focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-60',
        className,
      )}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value} disabled={option.disabled}>
          {option.label}
        </option>
      ))}
    </select>
  )
}

function FieldActions({
  changed,
  onReset,
  label,
}: {
  changed: boolean
  onReset(): void
  label: string
}) {
  if (!changed) return null
  return (
    <button
      type="button"
      title={label}
      onClick={onReset}
      className="flex size-7 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-foreground/6 hover:text-foreground"
    >
      <RotateCcw size={13} />
    </button>
  )
}

export function SchemaField(props: SchemaFieldProps) {
  const { t, locale } = useI18n()
  const [unionIndex, setUnionIndex] = useState(0)
  const schema = normalizeSchema(props.schema)
  const meta = getMeta(schema)
  const { value, onChange, disabled, hideLabel } = props

  const title = props.name ?? ''
  const description = localizeText(meta.description, locale)
  const comment = localizeText(meta.extra ?? meta.comment, locale)
  const changed = !same(props.value, props.initial)
  const required = !!meta.required && meta.default === undefined

  useEffect(() => {
    if (schema?.type !== 'union' || isConstUnion(schema)) return
    const choices = getChoices(schema)
    if (!choices.length) return
    const matched = choices.findIndex((choice) => validateLoose(choice, props.value))
    if (matched >= 0 && matched !== unionIndex) setUnionIndex(matched)
  }, [schema, props.value])

  if (!schema) return null
  if (meta.hidden && !changed) return null

  const labelNode = hideLabel ? null : (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-sm font-medium text-foreground">{title}</span>
        {required ? <span className="text-[10px] font-medium text-rose-500">{t('common.required')}</span> : null}
        {changed ? <span className="size-1.5 rounded-full bg-accent" title={t('plugins.unsaved')} /> : null}
        {meta.role === 'secret' ? <span className="rounded bg-foreground/6 px-1 py-0.5 text-[9px] text-muted">secret</span> : null}
      </div>
      {description ? <div className="mt-0.5 whitespace-pre-wrap text-xs leading-relaxed text-muted">{description}</div> : null}
      {comment ? <div className="mt-1 text-[11px] text-muted/70">{comment}</div> : null}
    </div>
  )

  // Inspector forms read top-down: label/description first, control below.
  // The old side-by-side row left huge empty areas on wide drawers.
  const rowClass = hideLabel
    ? 'flex min-w-0 flex-1 items-center gap-2'
    : 'group border-b border-border/50 py-4 last:border-0'

  const controlWrap = hideLabel ? 'min-w-0 flex-1' : 'mt-2 w-full'

  const control = renderControl()
  if (control === null) return null

  return (
    <div className={cn(rowClass, !hideLabel && 'border-b border-border/50 last:border-0')} data-path={props.path}>
      {labelNode}
      <div className={cn(controlWrap, 'flex items-start gap-1.5')}>
        <div className="min-w-0 flex-1">{control}</div>
        {!hideLabel ? <FieldActions changed={changed} label={t('common.reset')} onReset={() => onChange(cloneJSON(props.initial))} /> : null}
      </div>
    </div>
  )

  function renderControl() {
    if (!schema) return null
    const type = schema.type

    if (type === 'string') {
      const role = meta.role
      if (role === 'textarea' || role === 'markdown') {
        return (
          <TextArea
            fullWidth
            rows={4}
            value={value ?? ''}
            disabled={disabled}
            placeholder={localizeText(meta.default, locale)}
            onChange={(event) => onChange(event.target.value || undefined)}
          />
        )
      }
      if (role === 'secret') {
        return (
          <Input
            fullWidth
            type="password"
            value={value ?? ''}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value || undefined)}
          />
        )
      }
      if (role === 'datetime') {
        return (
          <Input
            fullWidth
            type="datetime-local"
            value={value ?? ''}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value || undefined)}
          />
        )
      }
      if (role === 'link' || role === 'url') {
        return (
          <Input
            fullWidth
            type="url"
            value={value ?? ''}
            disabled={disabled}
            placeholder="https://"
            onChange={(event) => onChange(event.target.value || undefined)}
          />
        )
      }
      return (
        <Input
          fullWidth
          value={value ?? ''}
          disabled={disabled}
          className={cn((role === 'code' || role === 'path' || role === 'expression') && 'wc-mono text-xs')}
          placeholder={typeof meta.default === 'string' ? meta.default : undefined}
          onChange={(event) => onChange(event.target.value || undefined)}
        />
      )
    }

    if (type === 'number') {
      const role = meta.role
      return (
        <div className="flex items-center gap-2">
          <Input
            fullWidth
            type="number"
            value={isNullable(value) ? '' : String(value)}
            disabled={disabled}
            min={meta.min}
            max={meta.max}
            step={meta.step ?? (role === 'ms' ? 1000 : undefined)}
            onChange={(event) => {
              const raw = event.target.value
              if (raw === '') return onChange(undefined)
              const parsed = Number(raw)
              onChange(Number.isNaN(parsed) ? undefined : parsed)
            }}
          />
          {role === 'ms' ? <span className="shrink-0 text-xs text-muted">ms</span> : null}
        </div>
      )
    }

    if (type === 'boolean') {
      return (
        <div className="flex h-9 items-center">
          <Switch isSelected={!!value} isDisabled={disabled} onChange={(selected) => onChange(selected)}>
            <Switch.Content>
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
            </Switch.Content>
          </Switch>
        </div>
      )
    }

    if (type === 'const') {
      return <span className="wc-mono text-xs text-muted">{JSON.stringify(schema.value)}</span>
    }

    if (type === 'bitset') {
      const bits = schema.bits ?? {}
      const selected = new Set<string>()
      if (Array.isArray(value)) value.forEach((item: string) => selected.add(item))
      else if (typeof value === 'number') {
        for (const [name, flag] of Object.entries(bits)) if ((value & flag) === flag) selected.add(name)
      }
      return (
        <div className="flex flex-wrap gap-3">
          {Object.entries(bits).map(([name, flag]) => (
            <Checkbox
              key={name}
              isSelected={typeof value === 'number' ? (value & flag) === flag : selected.has(name)}
              isDisabled={disabled}
              onChange={(checked) => {
                if (typeof value === 'number') return onChange(checked ? value | flag : value & ~flag)
                const next = new Set(selected)
                if (checked) next.add(name)
                else next.delete(name)
                onChange([...next])
              }}
            >
              <Checkbox.Content>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                {name}
              </Checkbox.Content>
            </Checkbox>
          ))}
        </div>
      )
    }

    if (type === 'union') {
      const choices = getChoices(schema)
      if (isConstUnion(schema)) {
        const current = choices.findIndex((choice) => choice.value === value)
        return (
          <NativeSelect
            value={current >= 0 ? String(current) : ''}
            disabled={disabled}
            onChange={(raw) => {
              if (raw === '') return onChange(undefined)
              const index = Number(raw)
              if (Number.isNaN(index)) return
              onChange(choices[index]?.value)
            }}
            options={[
              ...(!required && current < 0 ? [{ value: '', label: '—' }] : []),
              ...choices.map((choice, index) => ({
                value: String(index),
                label: localizeText(choice.meta?.description, locale) || String(choice.value),
                disabled: !!choice.meta?.disabled,
              })),
            ]}
          />
        )
      }
      if (!choices.length) {
        return <span className="text-xs text-muted">{t('common.noData')}</span>
      }
      const safeIndex = Math.min(Math.max(unionIndex, 0), choices.length - 1)
      const active = choices[safeIndex]
      return (
        <div className="space-y-2">
          {choices.length > 1 ? (
            <NativeSelect
              value={String(safeIndex)}
              disabled={disabled}
              onChange={(raw) => {
                const index = Number(raw)
                if (Number.isNaN(index)) return
                setUnionIndex(index)
                onChange(branchDefault(choices[index]))
              }}
              options={choices.map((choice, index) => ({
                value: String(index),
                label: localizeText(choice.meta?.description, locale) || `${t('common.optional')} ${index + 1}`,
              }))}
            />
          ) : null}
          <div className="rounded-xl border border-border bg-background/40 p-3">
            <SchemaField
              schema={active}
              value={value}
              initial={props.initial}
              disabled={disabled}
              onChange={onChange}
              hideLabel
            />
          </div>
        </div>
      )
    }

    if (type === 'object') {
      const fields = schema.dict ?? {}
      const collapse = meta.collapse
      const body = (
        <div className="space-y-0.5">
          {Object.entries(fields).map(([key, child]) => (
            <SchemaField
              key={key}
              name={key}
              path={props.path ? `${props.path}.${key}` : key}
              schema={child}
              value={value?.[key]}
              initial={props.initial?.[key]}
              disabled={disabled}
              onChange={(childValue) => {
                const next = { ...(value ?? {}) }
                if (childValue === undefined) delete next[key]
                else next[key] = childValue
                onChange(Object.keys(next).length ? next : undefined)
              }}
            />
          ))}
        </div>
      )
      if (collapse) {
        return (
          <details className="group rounded-xl border border-border bg-background/40" open={false}>
            <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 text-xs font-medium text-muted">
              {description || title}
              <span className="transition-transform group-open:rotate-90">›</span>
            </summary>
            <div className="border-t border-border px-3">{body}</div>
          </details>
        )
      }
      return <div className="rounded-xl border border-border bg-background/40 px-3 py-1">{body}</div>
    }

    if (type === 'intersect') {
      return (
        <div className="space-y-3">
          {(schema.list ?? []).map((child, index) => (
            <SchemaField
              key={index}
              schema={child}
              value={value}
              initial={props.initial}
              disabled={disabled}
              onChange={onChange}
              hideLabel
            />
          ))}
        </div>
      )
    }

    if (type === 'dict') {
      return <DictEditor schema={schema} value={value} onChange={onChange} disabled={disabled} depth={(props.depth ?? 0) + 1} />
    }

    if (type === 'array') {
      return <ArrayEditor schema={schema} value={value} onChange={onChange} disabled={disabled} depth={(props.depth ?? 0) + 1} />
    }

    if (type === 'tuple') {
      return (
        <div className="space-y-2">
          {(schema.list ?? []).map((child, index) => (
            <div key={index} className="rounded-xl border border-border bg-background/40 px-3">
              <SchemaField
                schema={child}
                name={`[${index}]`}
                value={value?.[index]}
                initial={props.initial?.[index]}
                disabled={disabled}
                onChange={(childValue) => {
                  const next = [...(value ?? [])]
                  next[index] = childValue
                  onChange(next)
                }}
              />
            </div>
          ))}
        </div>
      )
    }

    // `any`, `function`, `is` and unknown types are edited as raw JSON.
    return <JsonValueEditor value={value} onChange={onChange} disabled={disabled} />
  }
}

function JsonValueEditor({
  value,
  onChange,
  disabled,
  rows = 4,
}: {
  value: any
  onChange(value: any): void
  disabled?: boolean
  rows?: number
}) {
  const [text, setText] = useState(() => JSON.stringify(value ?? null, null, 2))
  const [error, setError] = useState<string | null>(null)
  const focused = useRef(false)

  useEffect(() => {
    if (focused.current) return
    setText(JSON.stringify(value ?? null, null, 2))
  }, [value])

  return (
    <div>
      <TextArea
        fullWidth
        rows={rows}
        className="wc-mono text-xs"
        value={text}
        disabled={disabled}
        onFocus={() => (focused.current = true)}
        onBlur={() => {
          focused.current = false
          try {
            const parsed = JSON.parse(text)
            setError(null)
            onChange(parsed === null ? undefined : parsed)
          } catch {
            setError('JSON 格式不正确')
          }
        }}
        onChange={(event) => setText(event.target.value)}
      />
      {error ? (
        <div className="mt-1 flex items-center gap-1 text-[11px] text-rose-500">
          <AlertCircle size={12} /> {error}
        </div>
      ) : null}
    </div>
  )
}

function DictEditor({
  schema,
  value,
  onChange,
  disabled,
  depth,
}: {
  schema: SchemaJSON
  value: any
  onChange(value: any): void
  disabled?: boolean
  depth: number
}) {
  const { t } = useI18n()
  const entries = useMemo(() => Object.entries(value ?? {}), [value])
  const [pendingKey, setPendingKey] = useState('')

  function rename(oldKey: string, newKey: string) {
    if (oldKey === newKey) return
    const next: Record<string, any> = {}
    for (const [key, child] of Object.entries(value ?? {})) {
      next[key === oldKey ? newKey : key] = child
    }
    onChange(next)
  }

  function setEntry(key: string, childValue: any) {
    const next = { ...(value ?? {}) }
    if (childValue === undefined) delete next[key]
    else next[key] = childValue
    onChange(next)
  }

  return (
    <div className="space-y-2">
      {entries.map(([key, childValue]) => (
        <div key={key} className="rounded-xl border border-border bg-background/40 p-2.5">
          <div className="mb-1.5 flex items-center gap-2">
            <Input
              fullWidth
              value={key}
              disabled={disabled}
              className="wc-mono max-w-[220px] text-xs"
              onChange={(event) => rename(key, event.target.value)}
            />
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                const next = { ...(value ?? {}) }
                delete next[key]
                onChange(next)
              }}
              className="flex size-7 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-rose-500/10 hover:text-rose-500"
            >
              <Trash2 size={14} />
            </button>
          </div>
          <SchemaField schema={schema.inner} value={childValue} disabled={disabled} onChange={(next) => setEntry(key, next)} hideLabel depth={depth} />
        </div>
      ))}
      <div className="flex items-center gap-2">
        <Input
          fullWidth
          value={pendingKey}
          disabled={disabled}
          placeholder={t('common.add')}
          className="wc-mono max-w-[220px] text-xs"
          onChange={(event) => setPendingKey(event.target.value)}
        />
        <Button
          size="sm"
          variant="secondary"
          isDisabled={disabled || !pendingKey.trim() || pendingKey in (value ?? {})}
          onPress={() => {
            onChange({ ...(value ?? {}), [pendingKey.trim()]: metaOf(schema.inner) })
            setPendingKey('')
          }}
        >
          <Plus size={14} /> {t('common.add')}
        </Button>
      </div>
    </div>
  )
}

function ArrayEditor({
  schema,
  value,
  onChange,
  disabled,
  depth,
}: {
  schema: SchemaJSON
  value: any
  onChange(value: any): void
  disabled?: boolean
  depth: number
}) {
  const { t } = useI18n()
  const list: any[] = Array.isArray(value) ? value : []
  const meta = getMeta(schema)
  const canAdd = meta.max === undefined || list.length < meta.max

  function update(index: number, childValue: any) {
    const next = [...list]
    next[index] = childValue
    onChange(next)
  }

  function move(index: number, offset: number) {
    const target = index + offset
    if (target < 0 || target >= list.length) return
    const next = [...list]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    onChange(next)
  }

  return (
    <div className="space-y-2">
      {list.map((childValue, index) => (
        <div key={index} className="rounded-xl border border-border bg-background/40 p-2.5">
          <div className="mb-1.5 flex items-center gap-1">
            <span className="wc-mono rounded-md bg-foreground/6 px-1.5 py-0.5 text-[10px] text-muted">#{index + 1}</span>
            <div className="ms-auto flex items-center gap-0.5">
              <button
                type="button"
                disabled={disabled || index === 0}
                onClick={() => move(index, -1)}
                className="flex size-7 items-center justify-center rounded-lg text-muted hover:bg-foreground/6 hover:text-foreground disabled:opacity-30"
              >
                <ArrowUp size={13} />
              </button>
              <button
                type="button"
                disabled={disabled || index === list.length - 1}
                onClick={() => move(index, 1)}
                className="flex size-7 items-center justify-center rounded-lg text-muted hover:bg-foreground/6 hover:text-foreground disabled:opacity-30"
              >
                <ArrowDown size={13} />
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(list.filter((_, i) => i !== index))}
                className="flex size-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-rose-500/10 hover:text-rose-500"
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
          <SchemaField schema={schema.inner} value={childValue} disabled={disabled} onChange={(next) => update(index, next)} hideLabel depth={depth} />
        </div>
      ))}
      <Button
        size="sm"
        variant="secondary"
        isDisabled={disabled || !canAdd}
        onPress={() => onChange([...list, cloneJSON(metaOf(schema.inner))])}
      >
        <Plus size={14} /> {t('common.add')}
      </Button>
    </div>
  )
}

function metaOf(schema?: SchemaJSON): any {
  const meta = getMeta(schema)
  if (meta.default !== undefined) return cloneJSON(meta.default)
  switch (schema?.type) {
    case 'object':
    case 'dict':
    case 'intersect':
      return {}
    case 'array':
    case 'tuple':
      return []
    case 'string':
      return ''
    case 'number':
      return 0
    case 'boolean':
      return false
    default:
      return undefined
  }
}

export function SchemaForm({
  schema,
  value,
  onChange,
  initial,
  disabled,
}: {
  schema?: SchemaJSON
  value: any
  onChange(value: any): void
  initial?: any
  disabled?: boolean
}) {
  const root = normalizeSchema(schema)
  const { t } = useI18n()
  if (!root) {
    return <div className="py-6 text-center text-sm text-muted">{t('plugins.noSchema')}</div>
  }
  if (root.type === 'object' || root.type === 'intersect') {
    return (
      <div>
        {Object.entries(root.dict ?? {}).map(([key, child]) => (
          <SchemaField
            key={key}
            name={key}
            path={key}
            schema={child}
            value={value?.[key]}
            initial={initial?.[key]}
            disabled={disabled}
            onChange={(childValue) => {
              const next = { ...(value ?? {}) }
              if (childValue === undefined) delete next[key]
              else next[key] = childValue
              onChange(next)
            }}
          />
        ))}
        {(root.list ?? []).map((child, index) => (
          <SchemaField
            key={`intersect-${index}`}
            schema={child}
            value={value}
            initial={initial}
            disabled={disabled}
            onChange={onChange}
            hideLabel
          />
        ))}
      </div>
    )
  }
  return (
    <div className="py-1">
      <SchemaField schema={root} value={value} initial={initial} disabled={disabled} onChange={onChange} hideLabel />
    </div>
  )
}
