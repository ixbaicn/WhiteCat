import type { ReactNode } from 'react'
import { Drawer } from '@heroui/react'
import { cn } from '../lib/utils'

export interface InspectorProps {
  open: boolean
  onOpenChange(open: boolean): void
  title: ReactNode
  description?: ReactNode
  /** Rendered next to the title (status, switch, actions…). */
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
 * Layout: compact identity header (title + actions), optional tabs, scrollable
 * body built from card blocks, and a sticky action footer. The panel keeps the
 * workspace visible and the selection deep-linkable.
 */
export function Inspector({
  open,
  onOpenChange,
  title,
  description,
  actions,
  children,
  footer,
  width = 'sm:max-w-[760px]',
  tabs,
}: InspectorProps) {
  return (
    <Drawer.Backdrop isOpen={open} onOpenChange={onOpenChange}>
      <Drawer.Content placement="right" className={cn('w-full', width)}>
        <Drawer.Dialog className="flex h-full flex-col gap-0 overflow-hidden border-s border-border bg-background p-0 shadow-2xl sm:rounded-s-xl">
          <Drawer.CloseTrigger />
          <Drawer.Header className="relative shrink-0 border-b border-border bg-surface/85 px-5 py-4 pe-12 backdrop-blur-xl">
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">{title}</div>
              {actions ? <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">{actions}</div> : null}
            </div>
            {description ? <div className="mt-2 text-xs text-muted">{description}</div> : null}
            {tabs ? <div className="mt-3">{tabs}</div> : null}
          </Drawer.Header>
          <Drawer.Body className="wc-scroll min-h-0 flex-1 overflow-y-auto p-0">{children}</Drawer.Body>
          {footer ? (
            <Drawer.Footer className="shrink-0 border-t border-border bg-surface/85 px-5 py-3 backdrop-blur-xl">{footer}</Drawer.Footer>
          ) : null}
        </Drawer.Dialog>
      </Drawer.Content>
    </Drawer.Backdrop>
  )
}

/** A card block inside the inspector body. */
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
    <section className={cn('mx-5 mt-4 rounded-xl border border-border bg-surface p-4 first:mt-4', className)}>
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
