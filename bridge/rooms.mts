import { combine, displayLabel, isFilter, isPlatform, ROOM_LIMIT, validView, MAX_SHARED, ACTIVE_LIMIT } from '../hooks/shared.ts'
import type { Chef, Cook, Filter, SharedView } from '../types/index.d.ts'
import { withCook, patchCook } from '../hooks/team.ts'
import type { Ticket } from './events.mts'

type Room = { chef: Chef; cooks: Cook[]; tasks: Map<string, string>; expires?: number }
const LABEL_ID_LENGTH = 4
const MAX_CLAUDE_ID = 48
const CLAUDE_LEASE_MS = 20000
const idle = (): Chef => ({ tool: '', isBusy: false })
const fresh = (): Room => ({ chef: idle(), cooks: [], tasks: new Map() })

function spawn(room: Room, event: Ticket, now: number) {
  const id = event.id || event.task
  if (room.tasks.has(id) || room.tasks.size >= ACTIVE_LIMIT) return
  room.tasks.set(id, event.task)
  room.cooks = withCook(room.cooks, {
    id, name: displayLabel(event.role + ' · ' + id.slice(0, LABEL_ID_LENGTH)), type: event.role, model: event.model,
    status: 'cooking', startedAt: now, endedAt: 0, tool: '',
  })
}

function report(room: Room, event: Ticket, now: number) {
  const match = event.id || [...room.tasks].find(([, task]) => task === event.task && task)?.[0]
  if (!match || !room.tasks.delete(match)) return
  room.cooks = patchCook(room.cooks, match, { status: event.status, endedAt: now })
}

function apply(room: Room, event: Ticket, now: number) {
  switch (event.action) {
    case 'open': return
    case 'busy': room.chef = { isBusy: true, tool: '' }; return
    case 'idle': room.chef = idle(); return
    case 'spawn': return spawn(room, event, now)
    case 'report': return report(room, event, now)
    case 'tool':
      if (event.id) room.cooks = patchCook(room.cooks, event.id, { tool: event.tool })
      else room.chef = { tool: event.tool, isBusy: true }
      return
    case 'close':
      room.chef = idle()
      for (const id of room.tasks.keys()) report(room, { ...event, id, status: 'stopped' }, now)
  }
}

export function createRooms() {
  const rooms = new Map<string, Room>()
  function remember(key: string, room: Room) {
    rooms.delete(key)
    rooms.set(key, room)
    if (rooms.size > ROOM_LIMIT) {
      const inactive = [...rooms].find(([, item]) => !item.chef.isBusy && !item.tasks.size)
      const oldest = inactive?.[0] ?? rooms.keys().next().value
      if (oldest) rooms.delete(oldest)
    }
  }

  function expire(now: number) {
    for (const [key, room] of rooms) {
      if (room.expires && room.expires <= now) rooms.delete(key)
    }
  }

  function accept(event: Ticket, now: number) {
    expire(now)
    const room = rooms.get(event.room) ?? fresh()
    apply(room, event, now)
    remember(event.room, room)
  }

  function view(key: string): SharedView {
    const room = rooms.get(key)
    const platform = key.split('-')[0]
    if (!room || !isPlatform(platform)) return fresh()
    return { chef: room.chef, cooks: room.cooks.map(c => ({ ...c, id: key + ':' + c.id, platform })) }
  }

  function aggregate(filter: Filter, exclude?: string) {
    const keys = [...rooms.keys()].reverse()
    return combine(keys.filter(key => key !== exclude && (filter === 'all' || key.startsWith(filter + '-'))).map(view))
  }

  function sync(value: unknown, now: number): SharedView | undefined {
    if (!value || typeof value !== 'object') return
    const { room, filter, leave } = value as Record<string, unknown>
    if (typeof room !== 'string' || !/^claude-[0-9a-f]{24}$/.test(room)) return
    expire(now)
    if (leave === true) {
      rooms.delete(room)
      return { chef: idle(), cooks: [] }
    }
    if (!isFilter(filter) || !validView(value, MAX_SHARED)) return
    if (value.cooks.some(c => c.platform !== 'claude' || c.id.length > MAX_CLAUDE_ID)) return
    const previous = rooms.get(room)
    const next = { ...fresh(), chef: value.chef, cooks: value.cooks, expires: now + CLAUDE_LEASE_MS }
    if (previous && JSON.stringify([previous.chef, previous.cooks]) === JSON.stringify([next.chef, next.cooks])) {
      previous.expires = next.expires
    } else {
      remember(room, next)
    }
    // Return only peers. The pane keeps its richer private labels locally.
    return aggregate(filter, room)
  }

  function snapshot(key: string, now = Date.now()) {
    expire(now)
    const keys = [...rooms.keys()].reverse()
    const selected = isFilter(key) || rooms.has(key) ? key : keys[0]
    const state = isFilter(selected) ? aggregate(selected) : view(selected ?? '')
    return { keys, selected, ...state }
  }
  return { accept, snapshot, sync }
}
