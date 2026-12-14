import type { EngineInterface } from 'claude-code'
import type { Cook, Filter, SharedView } from '../types'
import { displayLabel, MAX_RETURNED, MAX_SHARED, validView } from './shared'

const SYNC_URL = 'http://127.0.0.1:47831/sync'
const SYNC_TIMEOUT = 800
const ROOM_ID_LENGTH = 24
const COOK_ID_LENGTH = 4

export const anonymousRoom = () => 'claude-' + crypto.randomUUID().replace(/-/g, '').slice(0, ROOM_ID_LENGTH)

// Short, synthetic display identifiers. The native task description, actual
// session and agent identifiers, prompts, arguments and results stay in Claude.
function publicCook(cook: Cook, index: number): Cook {
  const id = cook.startedAt.toString(36) + '-' + index.toString(36)
  const type = displayLabel(cook.type) || 'Agent'
  return {
    platform: 'claude', id, name: displayLabel(type + ' · ' + id.slice(-COOK_ID_LENGTH)), type,
    model: displayLabel(cook.model), tool: displayLabel(cook.tool), status: cook.status,
    startedAt: cook.startedAt, endedAt: cook.endedAt,
  }
}

type Transport = Pick<EngineInterface, 'http'>

async function post($: Transport, body: object) {
  return $.http.fetch(SYNC_URL, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-agent-kitchen': '1' },
    body: JSON.stringify(body), timeoutMs: SYNC_TIMEOUT, redirect: 'manual',
  })
}

export async function exchange($: Transport, room: string, filter: Filter, local: SharedView) {
  const response = await post($, {
    room, filter,
    chef: { tool: displayLabel(local.chef.tool), isBusy: local.chef.isBusy },
    cooks: local.cooks.slice(-MAX_SHARED).map(publicCook),
  })
  if (!response.ok) return
  const remote: unknown = JSON.parse(response.text)
  if (validView(remote, MAX_RETURNED)) return remote
}

export async function leave($: Transport, room: string) {
  if (room) await post($, { room, leave: true }).catch(() => undefined)
}
