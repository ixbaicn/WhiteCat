import {
  Bot,
  Boxes,
  Braces,
  ChartLine,
  Database,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  MessageSquare,
  Plug,
  Puzzle,
  Radio,
  Server,
  Settings2,
  Shield,
  Terminal,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import type { PackageData } from '../lib/types'
import { cn } from '../lib/utils'

const PALETTES = [
  'bg-violet-500/12 text-violet-500',
  'bg-sky-500/12 text-sky-500',
  'bg-emerald-500/12 text-emerald-500',
  'bg-amber-500/12 text-amber-500',
  'bg-rose-500/12 text-rose-500',
  'bg-cyan-500/12 text-cyan-500',
  'bg-fuchsia-500/12 text-fuchsia-500',
  'bg-indigo-500/12 text-indigo-500',
]

function hashCode(value: string): number {
  let hash = 0
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0
  }
  return Math.abs(hash)
}

function chooseIcon(pkg?: PackageData, name?: string): LucideIcon {
  const services = pkg?.manifest?.service?.implements ?? []
  const category = (pkg?.manifest?.category || pkg?.package?.keywords?.join(' ') || '').toLowerCase()
  const short = (name || pkg?.shortname || pkg?.package?.name || '').toLowerCase()
  if (services.includes('adapter') || /adapter|qq|telegram|discord|feishu|kook|onebot|satori/.test(short)) return Bot
  if (services.includes('database') || /database|sql|mongo|mysql|redis/.test(`${category} ${short}`)) return Database
  if (services.includes('server') || /server/.test(short)) return Server
  if (services.includes('console') || short === 'console' || short === 'config') return LayoutDashboard
  if (/market|registry/.test(short)) return Boxes
  if (/logger|log/.test(short)) return Terminal
  if (/http|request|proxy/.test(short)) return Globe
  if (/image|canvas|puppeteer|render/.test(`${category} ${short}`)) return ImageIcon
  if (/message|command|dialogue|chat/.test(short)) return MessageSquare
  if (/auth|permission|admin|user/.test(short)) return Shield
  if (/monitor|status|statistic|chart|analytics/.test(short)) return ChartLine
  if (/tool|helper|util/.test(short)) return Wrench
  if (services.some((service) => ['timer', 'cache'].includes(service))) return Settings2
  if (services.some((service) => ['model', 'assets'].includes(service))) return Braces
  if (/radio|broadcast|forward/.test(short)) return Radio
  if (/plugin/.test(short)) return Plug
  return Puzzle
}

export interface PluginIconProps {
  pkg?: PackageData
  name?: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}

const SIZES = {
  sm: { wrapper: 'size-8 rounded-lg', icon: 16, svg: 'size-4' },
  md: { wrapper: 'size-10 rounded-xl', icon: 20, svg: 'size-5' },
  lg: { wrapper: 'size-12 rounded-2xl', icon: 24, svg: 'size-6' },
  xl: { wrapper: 'size-16 rounded-2xl', icon: 30, svg: 'size-8' },
} as const

export function PluginIcon({ pkg, name, size = 'md', className }: PluginIconProps) {
  const custom = pkg?.manifest?.icon
  const palette = PALETTES[hashCode(pkg?.package?.name || name || 'plugin') % PALETTES.length]
  const dimensions = SIZES[size]

  if (custom?.pathData && custom.viewBox) {
    return (
      <span className={cn('flex shrink-0 items-center justify-center bg-surface-secondary', dimensions.wrapper, className)}>
        <svg viewBox={custom.viewBox} className={cn('text-foreground', dimensions.svg)} aria-hidden>
          <path d={custom.pathData} fill="currentColor" />
        </svg>
      </span>
    )
  }

  const Icon = chooseIcon(pkg, name)
  return (
    <span className={cn('flex shrink-0 items-center justify-center', palette, dimensions.wrapper, className)}>
      <Icon size={dimensions.icon} strokeWidth={1.9} aria-hidden />
    </span>
  )
}

export function PluginStatusDot({ health }: { health: string }) {
  const color = {
    active: 'bg-emerald-500',
    disabled: 'bg-zinc-400',
    loading: 'bg-sky-500',
    pending: 'bg-amber-500',
    failed: 'bg-rose-500',
    disposed: 'bg-zinc-400',
    unknown: 'bg-amber-500',
  }[health] ?? 'bg-zinc-400'
  return <span className={cn('inline-block size-2 rounded-full', color)} aria-hidden />
}
