import type { Cook, CookStatus } from '../types'

const KEPT_ORDERS = 40
const MODELS = ['haiku', 'sonnet', 'opus', 'fable'] as const

export const modelName = (id: string): string => MODELS.find(name => id.toLowerCase().includes(name)) ?? id

export const toolLabel = (tool: string): string => tool.startsWith('mcp__') ? tool.split('__').pop() ?? tool : tool

export const REPORT_STATUS: Record<'completed' | 'failed' | 'stopped', CookStatus> = {
  completed: 'served',
  failed: 'burnt',
  stopped: 'stopped',
}

// Bound the order history without evicting a long-running cook.
const retain = (list: Cook[]): Cook[] => {
  const done = list.filter(cook => cook.status !== 'cooking')
  if (done.length <= KEPT_ORDERS) return list
  const keep = new Set(done.sort((a, b) => a.endedAt - b.endedAt).slice(-KEPT_ORDERS))
  return list.filter(cook => cook.status === 'cooking' || keep.has(cook))
}

export const withCook = (list: readonly Cook[], cook: Cook): Cook[] =>
  retain([...list.filter(one => one.id !== cook.id), cook])

export const patchCook = (list: readonly Cook[], id: string, patch: Partial<Cook>): Cook[] =>
  retain(list.map(one => one.id === id ? { ...one, ...patch } : one))
