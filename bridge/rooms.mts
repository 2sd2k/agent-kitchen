import type { Chef, Cook } from '../types/index.d.ts'
import { withCook, patchCook } from '../hooks/team.ts'
import type { Ticket } from './events.mts'

type Room = { chef: Chef; cooks: Cook[]; tasks: Map<string, string> }
const LABEL_ID_LENGTH = 4
const MAX_ROOMS = 24
const MAX_ACTIVE = 128
const idle = (): Chef => ({ tool: '', isBusy: false })
const fresh = (): Room => ({ chef: idle(), cooks: [], tasks: new Map() })

function spawn(room: Room, event: Ticket, now: number) {
  const id = event.id || event.task
  if (room.tasks.has(id) || room.tasks.size >= MAX_ACTIVE) return
  room.tasks.set(id, event.task)
  room.cooks = withCook(room.cooks, {
    id, name: event.role + ' · ' + id.slice(0, LABEL_ID_LENGTH), type: event.role, model: event.model,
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
  function accept(event: Ticket, now: number) {
    const room = rooms.get(event.room) ?? fresh()
    apply(room, event, now)
    rooms.delete(event.room)
    rooms.set(event.room, room)
    if (rooms.size > MAX_ROOMS) {
      const inactive = [...rooms].find(([, item]) => !item.chef.isBusy && !item.tasks.size)
      const oldest = inactive?.[0] ?? rooms.keys().next().value
      if (oldest) rooms.delete(oldest)
    }
  }
  function snapshot(key: string) {
    const keys = [...rooms.keys()].reverse()
    const selected = rooms.has(key) ? key : keys[0]
    const { chef, cooks } = selected ? rooms.get(selected)! : fresh()
    return { keys, selected, chef, cooks }
  }
  return { accept, snapshot }
}
