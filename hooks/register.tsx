import { atom, read, update } from 'claude-code'
import type { Register, EngineInterface } from 'claude-code'

import type { Chef, Cook, Link, SharedView } from '../types'
import { modelName, patchCook, REPORT_STATUS, toolLabel, withCook } from './team'
import { combine, cookLabel, isFilter } from './shared'
import { anonymousRoom, exchange, leave } from './sync'
import { drawKitchen } from './view'
import { atTheStoves, atTheTables, summary } from './scene'

const PANE = 'agent-kitchen'
const TITLE = 'Kitchen'
// The pane reports its size in cells of its code font, not in pixels. One
// cell is taken as this many CSS pixels: the width measured on the desktop
// app, the height set a little under what was measured there, so the picture
// never runs past the pane's foot.
const CELL_PX = { width: 8.94, height: 20 }

// Change a tag when the value's fields change: it declines what an earlier
// version stored, which outlives a reload.
const cooksAtom = atom({ plugin: 'agent-kitchen', key: 'cooks' } as const, [], { shape: 'cooks-1' })
const chefAtom = atom({ plugin: 'agent-kitchen', key: 'chef' } as const, { tool: '', isBusy: false }, { shape: 'chef-1' })

const POLL_MS = 1500
const RETRY_MS = 5000
const disconnected = (): Link => ({ room: '', filter: 'all', remote: null })
const linkAtom = atom({ plugin: 'agent-kitchen', key: 'link' } as const, disconnected(), { shape: 'link-1' })

async function localView($: EngineInterface): Promise<SharedView> {
  return { cooks: await read($, cooksAtom), chef: await read($, chefAtom) }
}

async function disconnect($: EngineInterface) {
  const { room } = await read($, linkAtom)
  if (!room) return
  await update($, linkAtom, disconnected)
  await leave($, room)
}

// Each command gets a new generation. A slow response from a previous
// connection cannot repopulate the pane or start another polling chain.
async function poll($: EngineInterface, room: string): Promise<boolean> {
  const active = await read($, linkAtom)
  if (active.room !== room) return false
  const local = await localView($)
  const remote = (await exchange($, room, active.filter, local).catch(() => undefined)) ?? null
  // A write redraws the whole pane. Most polls bring back the kitchen as it
  // was, so the link is written only when what it shows has changed.
  const latest = await read($, linkAtom)
  const current = latest.room === room && isSameView(latest.remote, remote)
    ? latest
    : await update($, linkAtom, link => (link.room === room ? { ...link, remote } : link))
  if (current.room !== room) {
    await leave($, room)
    return false
  }
  $.clock.after(remote ? POLL_MS : RETRY_MS, () => { void poll($, room).catch(() => undefined) })
  return !!remote
}

const isSameView = (a: SharedView | null, b: SharedView | null): boolean => JSON.stringify(a) === JSON.stringify(b)

function visible(local: SharedView, link: Link): SharedView {
  if (!link.remote) return local
  if (link.filter !== 'all' && link.filter !== 'claude') return link.remote
  const cooks = local.cooks.map(cook => ({ ...cook, platform: 'claude' as const }))
  return combine([{ chef: local.chef, cooks }, link.remote])
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'kitchen', description: 'Agent kitchen · all, claude, codex, cursor or local', argumentHint: '[all|claude|codex|cursor|local]' })
    void $.ui.open({ id: PANE, title: TITLE })

    return next(e)
  })

  on('command.run', { command: 'kitchen' }, async ($, e) => {
    const mode = e.args.trim().toLowerCase()
    await $.ui.open({ id: PANE, title: TITLE })
    if (!mode) return { text: 'Kitchen pane opened.' }
    if (mode === 'local') {
      await disconnect($)
      return { text: 'Only this Claude session is visible. Sync is off.' }
    }
    if (!isFilter(mode)) return { text: 'Use /kitchen all, claude, codex, cursor or local.' }
    await disconnect($)
    const room = anonymousRoom()
    await update($, linkAtom, () => ({ room, filter: mode, remote: null }))
    const connected = await poll($, room)
    return { text: connected ? 'Kitchen synced · ' + mode : 'Local view · start Agent Kitchen on this computer. Retrying.' }
  })

  on('session.end', async ($, e, next) => {
    await disconnect($)
    return next(e)
  })

  // A new subagent takes a stove.
  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)
    const id = started.agentId
    if (id !== undefined) {
      const now = await $.clock.now()
      const cook: Cook = {
        id,
        name: e.description || e.subagentType,
        type: e.subagentType,
        model: modelName(started.model ?? e.model ?? e.parentModel),
        status: 'cooking',
        tool: '',
        startedAt: now,
        endedAt: 0,
      }
      await update($, cooksAtom, list => withCook(list, cook))
    }

    return started
  })

  // Each tool call shows what its cook, or the chef, has in hand. State is
  // written only when the tool's name changes, so a burst of calls of one tool
  // redraws nothing.
  on('tool.call', async ($, e, next) => {
    const tool = toolLabel(String(e.tool))
    const id = e.agentId
    if (id === undefined) {
      const chef = await read($, chefAtom)
      if (chef.tool !== tool) {
        await update($, chefAtom, (one: Chef) => ({ ...one, tool }))
      }
    } else {
      const cook = (await read($, cooksAtom)).find(one => one.id === id)
      if (cook && (cook.tool !== tool || cook.status !== 'cooking')) {
        await update($, cooksAtom, list => patchCook(list, id, { tool, status: 'cooking', endedAt: 0 }))
      }
    }

    return next(e)
  })

  // A report plates the dish: served, burnt (failed) or stopped.
  on('agent.report', async ($, e, next) => {
    const delivered = await next(e)
    const now = await $.clock.now()
    await update($, cooksAtom, list => patchCook(list, e.agentId, { status: REPORT_STATUS[e.status], endedAt: now }))

    return delivered
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      await update($, chefAtom, (one: Chef) => ({ ...one, isBusy: true }))
    }

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const ended = await next(e)
    if (e.agentId === undefined) {
      await update($, chefAtom, (): Chef => ({ tool: '', isBusy: false }))
    }

    return ended
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const link = await read($, linkAtom)
    const { cooks, chef } = visible(await localView($), link)
    const mode = link.room ? (link.remote ? 'Kitchen · ' + link.filter : 'Kitchen · offline') : ''
    const now = await $.clock.now()
    const counts = summary(cooks)
    const headline = `${mode ? mode + ' · ' : ''}Head chef (main session): ${chef.tool ? `on ${chef.tool}` : chef.isBusy ? 'thinking' : 'waiting'}. ${counts.cooking} cooking, ${counts.served} served, ${counts.failed} sent back.`

    if (e.surface === 'terminal') {
      const { Box, Text } = $.ui.resolve(e)

      return (
        <Box flexDirection="column">
          <Text>{headline}</Text>
          {atTheStoves(cooks).map(cook => (
            <Text>
              cooking {cookLabel(cook)} ({cook.type}, {cook.model}) {cook.tool}
            </Text>
          ))}
          {atTheTables(cooks).map(cook => (
            <Text dimColor>
              {cook.status} {cookLabel(cook)} ({cook.type}, {cook.model})
            </Text>
          ))}
        </Box>
      )
    }

    const { Box, Svg } = $.ui.resolve(e)
    const columns = e.props.bodyColumns
    const rows = e.props.scroll.bodyRows
    const { picture, size } = drawKitchen(now, chef, cooks, columns * CELL_PX.width, rows * CELL_PX.height, mode.toUpperCase() || undefined)

    return (
      <Box flexDirection="column">
        {/* Drawn as an image, not an interactive frame: a frame reloads blank on
            every redraw, and the picture uses no hover or tooltips. */}
        <Svg source={picture} alt={headline} {...size} />
      </Box>
    )
  })
}
