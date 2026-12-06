import { createElement, type ReactNode } from 'react'
import { cn } from '../lib/utils'

/**
 * A deliberately small, escape-first Markdown renderer.
 *
 * Plugin descriptions and usage notes come either from local packages or from
 * a remote registry, therefore we never inject raw HTML into the page.
 */

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
}

function safeHref(href: string): string | undefined {
  try {
    const url = new URL(href, window.location.origin)
    if (url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'mailto:') return url.toString()
  } catch {}
  return undefined
}

function inline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = []
  // tokenize: code spans, links, bold, italic
  const pattern = /(`[^`]+`)|(\[([^\]]+)\]\(([^)\s]+)\))|(\*\*[^*]+\*\*)|(\*[^*]+\*)/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  let index = 0
  while ((match = pattern.exec(text))) {
    if (match.index > lastIndex) {
      nodes.push(escapeHtml(text.slice(lastIndex, match.index)))
    }
    const key = `${keyPrefix}-i${index++}`
    if (match[1]) {
      nodes.push(
        <code key={key} className="rounded-md border border-border bg-background-secondary px-1.5 py-0.5 font-mono text-[0.8125em]">
          {match[1].slice(1, -1)}
        </code>,
      )
    } else if (match[3]) {
      const href = safeHref(match[4])
      nodes.push(
        href ? (
          <a key={key} href={href} target="_blank" rel="noopener noreferrer">
            {match[3]}
          </a>
        ) : (
          <span key={key}>{match[3]}</span>
        ),
      )
    } else if (match[5]) {
      nodes.push(<strong key={key}>{match[5].slice(2, -2)}</strong>)
    } else if (match[6]) {
      nodes.push(<em key={key}>{match[6].slice(1, -1)}</em>)
    }
    lastIndex = match.index + match[0].length
  }
  if (lastIndex < text.length) nodes.push(escapeHtml(text.slice(lastIndex)))
  return nodes
}

interface Block {
  type: 'heading' | 'paragraph' | 'code' | 'quote' | 'list' | 'hr' | 'table'
  level?: number
  lines: string[]
  ordered?: boolean
}

function parseBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const blocks: Block[] = []
  let index = 0
  while (index < lines.length) {
    const line = lines[index]
    if (!line.trim()) {
      index += 1
      continue
    }
    if (line.startsWith('```')) {
      const content: string[] = []
      index += 1
      while (index < lines.length && !lines[index].startsWith('```')) {
        content.push(lines[index])
        index += 1
      }
      index += 1
      blocks.push({ type: 'code', lines: content })
      continue
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, lines: [heading[2]] })
      index += 1
      continue
    }
    if (/^\s*(---|\*\*\*|___)\s*$/.test(line)) {
      blocks.push({ type: 'hr', lines: [] })
      index += 1
      continue
    }
    if (/^\s*>\s?/.test(line)) {
      const content: string[] = []
      while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
        content.push(lines[index].replace(/^\s*>\s?/, ''))
        index += 1
      }
      blocks.push({ type: 'quote', lines: content })
      continue
    }
    const bullet = /^\s*([-*+]|\d+\.)\s+/.exec(line)
    if (bullet) {
      const ordered = /\d/.test(bullet[1])
      const content: string[] = []
      while (index < lines.length && /^\s*([-*+]|\d+\.)\s+/.test(lines[index])) {
        content.push(lines[index].replace(/^\s*([-*+]|\d+\.)\s+/, ''))
        index += 1
      }
      blocks.push({ type: 'list', lines: content, ordered })
      continue
    }
    const content: string[] = []
    while (
      index < lines.length &&
      lines[index].trim() &&
      !lines[index].startsWith('```') &&
      !/^(#{1,6})\s+/.test(lines[index]) &&
      !/^\s*([-*+]|\d+\.)\s+/.test(lines[index]) &&
      !/^\s*>\s?/.test(lines[index])
    ) {
      content.push(lines[index])
      index += 1
    }
    blocks.push({ type: 'paragraph', lines: content })
  }
  return blocks
}

export function Markdown({ source, className }: { source?: string; className?: string }) {
  if (!source) return null
  const blocks = parseBlocks(source)
  return (
    <div className={cn('wc-markdown', className)}>
      {blocks.map((block, index) => {
        const key = `b${index}`
        switch (block.type) {
          case 'code':
            return (
              <pre key={key}>
                <code>{block.lines.join('\n')}</code>
              </pre>
            )
          case 'heading': {
            const tag = `h${Math.min(block.level ?? 2, 6)}`
            return createElement(tag, { key }, inline(block.lines.join(' '), key))
          }
          case 'quote':
            return <blockquote key={key}>{inline(block.lines.join('\n'), key)}</blockquote>
          case 'list':
            return block.ordered ? (
              <ol key={key}>
                {block.lines.map((line, i) => (
                  <li key={`${key}-${i}`}>{inline(line, `${key}-${i}`)}</li>
                ))}
              </ol>
            ) : (
              <ul key={key}>
                {block.lines.map((line, i) => (
                  <li key={`${key}-${i}`}>{inline(line, `${key}-${i}`)}</li>
                ))}
              </ul>
            )
          case 'hr':
            return <hr key={key} className="my-4 border-border" />
          default:
            return <p key={key}>{inline(block.lines.join('\n'), key)}</p>
        }
      })}
    </div>
  )
}
