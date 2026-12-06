import type { ReactNode } from 'react'
import { Alert, Button, Card, Chip, ProgressBar, Skeleton, Spinner } from '@heroui/react'
import { AlertTriangle, Inbox, RotateCw, type LucideIcon } from 'lucide-react'
import { cn } from '../lib/utils'
import { useI18n } from '../lib/i18n'
import type { PluginHealth } from '../lib/plugin'

export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
}: {
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  eyebrow?: ReactNode
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow ? <div className="mb-1.5 text-xs font-medium tracking-wide text-muted uppercase">{eyebrow}</div> : null}
        <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground md:text-3xl">{title}</h1>
        {subtitle ? <p className="mt-1.5 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export function Section({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
  padded = true,
}: {
  title?: ReactNode
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
  padded?: boolean
}) {
  return (
    <Card className={cn('gap-0 border border-border bg-surface shadow-none', className)}>
      {title || actions ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            {title ? <div className="text-sm font-semibold text-foreground">{title}</div> : null}
            {description ? <div className="mt-0.5 text-xs text-muted">{description}</div> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      <div className={cn(padded && 'p-5', bodyClassName)}>{children}</div>
    </Card>
  )
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  progress,
  tone = 'accent',
  footer,
}: {
  label: ReactNode
  value: ReactNode
  hint?: ReactNode
  icon?: LucideIcon
  progress?: number
  tone?: 'accent' | 'success' | 'warning' | 'danger' | 'neutral'
  footer?: ReactNode
}) {
  const toneClass = {
    accent: 'bg-accent/10 text-accent',
    success: 'bg-emerald-500/10 text-emerald-500',
    warning: 'bg-amber-500/10 text-amber-500',
    danger: 'bg-rose-500/10 text-rose-500',
    neutral: 'bg-foreground/5 text-muted',
  }[tone]
  const barClass = {
    accent: 'bg-accent',
    success: 'bg-emerald-500',
    warning: 'bg-amber-500',
    danger: 'bg-rose-500',
    neutral: 'bg-foreground/40',
  }[tone]
  return (
    <Card className="gap-0 border border-border bg-surface p-5 shadow-none">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-medium text-muted">{label}</div>
          <div className="mt-2 truncate text-2xl font-semibold tracking-tight text-foreground">{value}</div>
          {hint ? <div className="mt-1 text-xs text-muted">{hint}</div> : null}
        </div>
        {Icon ? (
          <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', toneClass)}>
            <Icon size={20} strokeWidth={1.9} />
          </span>
        ) : null}
      </div>
      {progress !== undefined ? (
        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-foreground/8">
          <div
            className={cn('h-full rounded-full transition-[width] duration-500', barClass)}
            style={{ width: `${Math.min(Math.max(progress * 100, 0), 100)}%` }}
          />
        </div>
      ) : null}
      {footer ? <div className="mt-3 text-xs text-muted">{footer}</div> : null}
    </Card>
  )
}

export function EmptyState({
  title,
  description,
  icon: Icon = Inbox,
  action,
  className,
}: {
  title: ReactNode
  description?: ReactNode
  icon?: LucideIcon
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-surface-secondary text-muted">
        <Icon size={26} strokeWidth={1.6} />
      </span>
      <div className="text-base font-medium text-foreground">{title}</div>
      {description ? <div className="mt-1.5 max-w-md text-sm text-muted">{description}</div> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}

export function LoadingState({ label, className }: { label?: ReactNode; className?: string }) {
  const { t } = useI18n()
  return (
    <div className={cn('flex items-center justify-center gap-3 px-6 py-16 text-sm text-muted', className)}>
      <Spinner size="sm" />
      {label ?? t('common.loading')}
    </div>
  )
}

export function ErrorState({
  title,
  description,
  onRetry,
  retryLabel,
  className,
}: {
  title: ReactNode
  description?: ReactNode
  onRetry?: () => void
  retryLabel?: ReactNode
  className?: string
}) {
  const { t } = useI18n()
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-500">
        <AlertTriangle size={26} strokeWidth={1.7} />
      </span>
      <div className="text-base font-medium text-foreground">{title}</div>
      {description ? <div className="mt-1.5 max-w-md text-sm text-muted">{description}</div> : null}
      {onRetry ? (
        <Button className="mt-5" size="sm" variant="secondary" onPress={onRetry}>
          <RotateCw size={15} />
          {retryLabel ?? t('common.retry')}
        </Button>
      ) : null}
    </div>
  )
}

export function InfoRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border/60 py-2.5 last:border-0">
      <span className="shrink-0 text-xs text-muted">{label}</span>
      <span className="min-w-0 break-words text-right text-xs font-medium text-foreground">{children}</span>
    </div>
  )
}

const HEALTH_META: Record<PluginHealth, { className: string; label: string }> = {
  active: { className: 'bg-emerald-500/12 text-emerald-500', label: 'plugins.status.active' },
  disabled: { className: 'bg-foreground/6 text-muted', label: 'plugins.status.disabled' },
  loading: { className: 'bg-sky-500/12 text-sky-500', label: 'plugins.status.loading' },
  pending: { className: 'bg-amber-500/12 text-amber-600', label: 'plugins.status.pending' },
  failed: { className: 'bg-rose-500/12 text-rose-500', label: 'plugins.status.failed' },
  disposed: { className: 'bg-foreground/6 text-muted', label: 'plugins.status.disposed' },
  unknown: { className: 'bg-amber-500/12 text-amber-600', label: 'plugins.status.unknown' },
}

export function HealthChip({ health, className }: { health: PluginHealth; className?: string }) {
  const { t } = useI18n()
  const meta = HEALTH_META[health] ?? HEALTH_META.unknown
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium', meta.className, className)}>
      <span
        className={cn('size-1.5 rounded-full', {
          'bg-emerald-500': health === 'active',
          'bg-sky-500': health === 'loading',
          'bg-amber-500': health === 'pending' || health === 'unknown',
          'bg-rose-500': health === 'failed',
          'bg-foreground/35': health === 'disabled' || health === 'disposed',
        })}
      />
      {t(meta.label as any)}
    </span>
  )
}

export function ToneChip({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode
  tone?: 'accent' | 'success' | 'warning' | 'danger' | 'neutral' | 'info'
  className?: string
}) {
  const tones = {
    accent: 'bg-accent/10 text-accent',
    success: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
    warning: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
    danger: 'bg-rose-500/12 text-rose-500',
    info: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
    neutral: 'bg-foreground/6 text-muted',
  }
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium', tones[tone], className)}>
      {children}
    </span>
  )
}

export function SkeletonRows({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: rows }).map((_, index) => (
        <Skeleton key={index} className="h-12 w-full rounded-xl" />
      ))}
    </div>
  )
}

export function Notice({
  title,
  description,
  status = 'accent',
  action,
}: {
  title: ReactNode
  description?: ReactNode
  status?: 'accent' | 'danger' | 'warning' | 'success' | 'default'
  action?: ReactNode
}) {
  return (
    <Alert>
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{title}</Alert.Title>
        {description ? <Alert.Description>{description}</Alert.Description> : null}
        {action ? <div className="mt-3">{action}</div> : null}
      </Alert.Content>
    </Alert>
  )
}

export function MiniProgress({ value, tone = 'accent' }: { value: number; tone?: 'accent' | 'success' | 'warning' | 'danger' }) {
  const bars = {
    accent: 'bg-accent',
    success: 'bg-emerald-500',
    warning: 'bg-amber-500',
    danger: 'bg-rose-500',
  }
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/8">
      <div className={cn('h-full rounded-full transition-[width] duration-500', bars[tone])} style={{ width: `${Math.min(Math.max(value * 100, 0), 100)}%` }} />
    </div>
  )
}

export { Chip, Alert, ProgressBar }
