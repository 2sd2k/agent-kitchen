import type { Chef, Cook, Platform, SharedView, Filter } from '../types'

export const PLATFORM_LABEL = { claude: 'Claude', codex: 'Codex', cursor: 'Cursor' } as const
export const PLATFORM_COLOR = { claude: '#ffa35b', codex: '#59e8a0', cursor: '#76bcff' } as const
export const FILTERS: Filter[] = ['all', 'claude', 'codex', 'cursor']
export const ROLE_LENGTH = 64
export const ACTIVE_LIMIT = 128
export const MAX_SHARED = ACTIVE_LIMIT + 40 // recent orders kept by the native pane
const ID_LIMIT = 96
export const ROOM_LIMIT = 24
export const MAX_RETURNED = MAX_SHARED * ROOM_LIMIT

export const isPlatform = (value: unknown): value is Platform =>
  value === 'claude' || value === 'codex' || value === 'cursor'

export const isFilter = (value: unknown): value is Filter => value === 'all' || isPlatform(value)

export function displayLabel(value: string): string {
  return value.replace(/[\x00-\x1f]/g, ' ').trim().slice(0, ROLE_LENGTH)
}

function validLabel(value: unknown): value is string {
  return typeof value === 'string' && value.length <= ROLE_LENGTH && displayLabel(value) === value
}

function validCook(value: unknown): value is Cook {
  if (!value || typeof value !== 'object') return false
  const cook = value as Cook
  return typeof cook.id === 'string' && cook.id.length <= ID_LIMIT && /^[a-z0-9:-]+$/.test(cook.id)
    && isPlatform(cook.platform) && validLabel(cook.name) && validLabel(cook.type)
    && validLabel(cook.model) && validLabel(cook.tool)
    && ['cooking', 'served', 'stopped', 'burnt'].includes(cook.status)
    && Number.isSafeInteger(cook.startedAt) && Number.isSafeInteger(cook.endedAt)
}

export function validView(value: unknown, limit: number): value is SharedView {
  if (!value || typeof value !== 'object') return false
  const { chef, cooks } = value as SharedView
  return !!chef && typeof chef.isBusy === 'boolean' && validLabel(chef.tool)
    && Array.isArray(cooks) && cooks.length <= limit && cooks.every(validCook)
}

// Prefer the latest busy chef. Interleaving rooms prevents one busy platform
// from taking every visible stove in a mixed kitchen.
export function combine(views: SharedView[]): SharedView {
  const chef: Chef = views.find(view => view.chef.isBusy)?.chef ?? { tool: '', isBusy: false }
  const active = views.map(view => view.cooks.filter(cook => cook.status === 'cooking'))
  const cooks = views.flatMap(view => view.cooks.filter(cook => cook.status !== 'cooking'))
  const longest = Math.max(0, ...active.map(list => list.length))
  for (let i = longest; i > 0; i--) {
    for (const list of active) {
      const cook = list[list.length - i]
      if (cook) cooks.push(cook)
    }
  }
  return { chef, cooks }
}

export const cookLabel = (cook: Cook): string =>
  cook.platform ? PLATFORM_LABEL[cook.platform] + ' · ' + cook.name : cook.name
