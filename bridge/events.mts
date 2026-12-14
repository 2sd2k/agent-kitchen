import { createHash } from 'node:crypto'
import type { CookStatus } from '../types/index.d.ts'
import { modelName, toolLabel } from '../hooks/team.ts'

export const events = {
  codex: ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'SubagentStart', 'SubagentStop', 'Stop', 'Interrupt', 'SessionEnd'],
  cursor: ['sessionStart', 'beforeSubmitPrompt', 'postToolUse', 'postToolUseFailure', 'subagentStart', 'subagentStop', 'stop', 'sessionEnd'],
} as const
export type Host = keyof typeof events
type Fields = Record<string, unknown>
const LABEL_LENGTH = 64
const DIGEST_LENGTH = 24
const string = (value: unknown): string => typeof value === 'string' ? value : ''
const label = (value: unknown): string => string(value).replace(/[\x00-\x1f]/g, ' ').trim().slice(0, LABEL_LENGTH)
const hash = (value: string): string => value ? createHash('sha256').update(value).digest('hex').slice(0, DIGEST_LENGTH) : ''

export type Ticket = {
  room: string
  action: 'open' | 'busy' | 'idle' | 'close' | 'tool' | 'spawn' | 'report'
  id: string
  task: string
  role: string
  model: string
  tool: string
  status: Exclude<CookStatus, 'cooking'>
}

const outcome = (status: unknown): Ticket['status'] => {
  if (status === 'error' || status === 'failed') return 'burnt'
  if (status === 'aborted' || status === 'cancelled' || status === 'stopped') return 'stopped'
  return 'served'
}

const actionFor = (name: string): Ticket['action'] => {
  switch (name.toLowerCase()) {
    case 'sessionstart': return 'open'
    case 'sessionend': return 'close'
    case 'beforesubmitprompt':
    case 'userpromptsubmit': return 'busy'
    case 'subagentstart': return 'spawn'
    case 'subagentstop': return 'report'
    case 'pretooluse':
    case 'posttooluse':
    case 'posttoolusefailure': return 'tool'
    default: return 'idle'
  }
}

// Reduce to display metadata before crossing the local socket. Cursor stop
// records can omit an ID, so correlate the task by digest without displaying it.
export function ticket(host: Host, input: Fields): Ticket | undefined {
  const name = string(input.hook_event_name)
  if (!events[host].some(event => event === name)) return
  const cursor = host === 'cursor'
  const session = cursor ? string(input.parent_conversation_id) || string(input.conversation_id) : string(input.session_id)
  if (!session) return
  const id = hash(string(cursor ? input.subagent_id : input.agent_id))
  const action = actionFor(name)
  const task = cursor ? hash(string(input.task)) : ''
  if ((action === 'spawn' || action === 'report') && !id && !task) return
  return {
    room: host + '-' + hash(session), action, id, task,
    role: label(cursor ? input.subagent_type : input.agent_type) || 'Agent',
    model: modelName(label(cursor ? input.subagent_model ?? input.model_id ?? input.model : input.model)),
    tool: label(toolLabel(string(input.tool_name))),
    status: outcome(input.status),
  }
}

export function reply(host: Host, name: unknown) {
  if (host === 'cursor') {
    if (name === 'subagentStart') return { permission: 'allow' }
    if (name === 'beforeSubmitPrompt') return { continue: true }
  }
  return {}
}

const digest = (value: unknown) => typeof value === 'string' && /^(?:[0-9a-f]{24})?$/.test(value)
export function isTicket(value: unknown): value is Ticket {
  if (!value || typeof value !== 'object') return false
  const { room, action, id, task, role, model, tool, status } = value as Fields
  if (typeof room !== 'string' || !/^(codex|cursor)-[0-9a-f]{24}$/.test(room)) return false
  if (!digest(id) || !digest(task) || ((action === 'spawn' || action === 'report') && !id && !task)) return false
  return ['open', 'busy', 'idle', 'close', 'tool', 'spawn', 'report'].includes(string(action))
    && ['served', 'burnt', 'stopped'].includes(string(status))
    && [role, model, tool].every(field => typeof field === 'string' && label(field) === field)
}
