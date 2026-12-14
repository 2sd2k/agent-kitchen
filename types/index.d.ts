export type CookStatus = 'cooking' | 'served' | 'burnt' | 'stopped'

export type Platform = 'claude' | 'codex' | 'cursor'
export type Filter = Platform | 'all'
export type SharedView = { chef: Chef; cooks: Cook[] }
export type Link = { room: string; filter: Filter; remote: SharedView | null }

export type Cook = {
  platform?: Platform
  id: string
  /** The Agent call's short description of the task. */
  name: string
  /** The subagent type (general-purpose, code-reviewer, ...). */
  type: string
  /** haiku, sonnet, opus, fable, or the raw model id. */
  model: string
  status: CookStatus
  /** The last tool the cook called; empty before its first call. */
  tool: string
  startedAt: number
  /** 0 while cooking. */
  endedAt: number
}

export type Chef = {
  /** The last tool the main session called. */
  tool: string
  /** True between the main loop's turn start and turn end. */
  isBusy: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'agent-kitchen': { cooks: Shaped<Cook[]>; chef: Shaped<Chef>; link: Shaped<Link> }
  }
}
