import { describe, expect, it } from 'vitest'
import { ConsoleClient } from '../src/lib/protocol'

function createClient() {
  const client = new ConsoleClient()
  const dispatch = (type: string, body: any) => (client as any).dispatch({ type, body })
  return { client, dispatch }
}

describe('console protocol store', () => {
  it('stores data payloads', () => {
    const { client, dispatch } = createClient()
    dispatch('data', { key: 'status', value: { cpu: [0, 1] } })
    expect(client.data.status).toEqual({ cpu: [0, 1] })
  })

  it('merges patch payloads for objects', () => {
    const { client, dispatch } = createClient()
    dispatch('data', { key: 'market', value: { data: { a: 1 }, total: 0 } })
    dispatch('patch', { key: 'market', value: { total: 5 } })
    expect(client.data.market).toEqual({ data: { a: 1 }, total: 5 })
  })

  it('appends patch payloads for arrays (log stream)', () => {
    const { client, dispatch } = createClient()
    dispatch('data', { key: 'logs', value: [{ content: 'a' }] })
    dispatch('patch', { key: 'logs', value: [{ content: 'b' }] })
    expect(client.data.logs.map((item: any) => item.content)).toEqual(['a', 'b'])
  })

  it('resolves pending requests through response frames', async () => {
    const { client, dispatch } = createClient()
    ;(client as any).socket = { readyState: 1, send: (raw: string) => {
      const payload = JSON.parse(raw)
      queueMicrotask(() => dispatch('response', { id: payload.id, value: 42 }))
    } }
    await expect(client.send('test/echo')).resolves.toBe(42)
    ;(client as any).socket = { readyState: 1, send: (raw: string) => {
      const payload = JSON.parse(raw)
      queueMicrotask(() => dispatch('response', { id: payload.id, error: { message: 'boom' } }))
    } }
    await expect(client.send('test/fail')).rejects.toThrow('boom')
  })

  it('notifies subscribers when data changes', () => {
    const { client, dispatch } = createClient()
    let changes = 0
    const off = client.subscribe(() => (changes += 1))
    dispatch('data', { key: 'x', value: 1 })
    dispatch('data', { key: 'y', value: 2 })
    expect(changes).toBe(2)
    expect(client.getSnapshot().data.y).toBe(2)
    off()
    dispatch('data', { key: 'z', value: 3 })
    expect(changes).toBe(2)
  })

  it('rejects requests when the socket is not connected', async () => {
    const client = new ConsoleClient()
    await expect(client.send('x')).rejects.toThrow('尚未连接')
  })
})
