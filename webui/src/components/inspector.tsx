import type { ReactNode } from 'react'
import { Drawer } from '@heroui/react'
import { cn } from '../lib/utils'

export interface InspectorProps {
  open: boolean
  onOpenChange(open: boolean): void
  title: ReactNode
  description?: ReactNode
  /** Rendered below the title on the right side (status, switch, actions…). */
  actions?: ReactNode
  children: ReactNode
  footer?: ReactNode
  width?: string
  /** Optional tabs row rendered under the header. */
  tabs?: ReactNode
}

/**
 * Right-side inspector panel used instead of page navigation.
 *
 * This is the core interaction change of the v2 console: plugins, market
 * packages and other details open in place, the workspace stays visible and the
 * URL keeps a deep-linkable query parameter.
 */
export function Inspector({
  open,
  onOpenChange,
  title,
  description,
  actions,
  children,
  footer,
  width = 'sm:max-w-[720px]',
  tabs,
}: InspectorProps) {
  return (
    <Drawer.Backdrop isOpen={open} onOpenChange={onOpenChange}>
      <Drawer.Content placement="right" className={cn('w-full', width)}>
        <Drawer.Dialog className="flex h-full flex-col gap-0 overflow-hidden p-0">
          <Drawer.CloseTrigger />
          <Drawer.Header className="flex shrink-0 flex-col gap-3 border-b border-border px-6 py-5 pe-12">
            <div className="flex items-start gap-3">{title}</div>
            {description ? <div className="text-xs text-muted">{description}</div> : null}
            {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
            {tabs ? <div className="-mb-5 mt-1">{tabs}</div> : null}
          </Drawer.Header>
          <Drawer.Body className="wc-scroll min-h-0 flex-1 overflow-y-auto p-0">{children}</Drawer.Body>
          {footer ? <Drawer.Footer className="wc-inspector-footer shrink-0 px-6 py-3">{footer}</Drawer.Footer> : null}
        </Drawer.Dialog>
      </Drawer.Content>
    </Drawer.Backdrop>
  )
}

/** A padded block inside the inspector body. */
export function InspectorBlock({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: ReactNode
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('border-b border-border px-6 py-5 last:border-0', className)}>
      {title || actions ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            {title ? <div className="text-sm font-semibold text-foreground">{title}</div> : null}
            {description ? <div className="mt-0.5 text-xs text-muted">{description}</div> : null}
          </div>
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  )
}
