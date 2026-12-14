import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Chef, Cook, CookStatus } from '../types'
import { H_MIN, MIDDLE, NARROW, roomFor, WIDE, widthOf } from './pixels'
import type { Room } from './pixels'
import { atTheStoves, atTheTables, kitchenSvg, summary } from './scene'

const PANE = 'agent-kitchen'
const TITLE = 'Kitchen'
const KEPT_COOKS = 40 // finished cooks beyond this are forgotten, oldest first
// The pane reports its size in cells of its code font, not in pixels. One
// cell is taken as this many CSS pixels: the width measured on the desktop
// app, the height set a little under what was measured there, so the picture
// never runs past the pane's foot.
const CELL_PX = { width: 8.94, height: 20 }
const MODELS = ['haiku', 'sonnet', 'opus', 'fable'] as const

// Change a tag when the value's fields change: it declines what an earlier
// version stored, which outlives a reload.
const cooksAtom = atom({ plugin: 'agent-kitchen', key: 'cooks' } as const, [], { shape: 'cooks-1' })
const chefAtom = atom({ plugin: 'agent-kitchen', key: 'chef' } as const, { tool: '', isBusy: false }, { shape: 'chef-1' })

const modelName = (id: string): string => MODELS.find(name => id.toLowerCase().includes(name)) ?? id

/** An MCP tool's own name without its server prefix: mcp__server__do_thing reads do_thing. */
const toolLabel = (tool: string): string => (tool.startsWith('mcp__') ? (tool.split('__').pop() ?? tool) : tool)

// A room may be drawn up to this much smaller than life before a narrower
// layout is taken instead, so characters and names stay readable.
const MAX_SHRINK = 1.12
const LAYOUTS = [WIDE, MIDDLE, NARROW] // widest first
// A picture may hold 131072 characters. A room this full is drawn at its
// shortest instead: it leaves a gap below, and never an empty pane.
const PICTURE_BUDGET = 124000

type Fit = { room: Room; short: Room; paneWidth: number; height: number; width?: number }

/** The height of a room's picture drawn `paneWidth` CSS pixels across. */
const drawnHeight = (room: Room, paneWidth: number): number => Math.round((paneWidth * room.h) / room.w)

/**
 * The room and the picture's box for a pane `columns` by `rows` cells: the
 * widest layout the pane shows near life size, as tall as the pane's own
 * proportions make it, drawn the slot's whole width (no `width`: the element
 * takes the slot). A pane wider than the shortest room gets that room, as
 * wide as its height allows.
 */
const fitTo = (columns: number, rows: number): Fit => {
  const paneWidth = Math.max(1, columns * CELL_PX.width)
  const paneHeight = Math.max(1, rows * CELL_PX.height)
  const layout = LAYOUTS.find(one => widthOf(one) <= paneWidth * MAX_SHRINK) ?? NARROW
  const w = widthOf(layout)
  const short = roomFor(layout, H_MIN)
  const wanted = Math.round((w * paneHeight) / paneWidth)
  if (wanted < H_MIN) {
    return { room: short, short, paneWidth, height: Math.round(paneHeight), width: Math.round((paneHeight * w) / H_MIN) }
  }
  const room = roomFor(layout, wanted)

  return { room, short, paneWidth, height: drawnHeight(room, paneWidth) }
}

const REPORT_STATUS: Record<'completed' | 'failed' | 'stopped', CookStatus> = {
  completed: 'served',
  failed: 'burnt',
  stopped: 'stopped',
}

const withCook = (list: readonly Cook[], cook: Cook): Cook[] => {
  const others = list.filter(one => one.id !== cook.id)
  return [...others, cook].slice(-KEPT_COOKS)
}

const patchCook = (list: readonly Cook[], id: string, patch: Partial<Cook>): Cook[] =>
  list.map(one => (one.id === id ? { ...one, ...patch } : one))

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'kitchen', description: 'Show the subagents of this session as a kitchen' })
    void $.ui.open({ id: PANE, title: TITLE })

    return next(e)
  })

  on('command.run', { command: 'kitchen' }, async $ => {
    await $.ui.open({ id: PANE, title: TITLE })

    return { text: 'Kitchen pane opened.' }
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
    const cooks = await read($, cooksAtom)
    const chef = await read($, chefAtom)
    const now = await $.clock.now()
    const counts = summary(cooks)
    const headline = `Head chef (main session): ${chef.tool ? `on ${chef.tool}` : chef.isBusy ? 'thinking' : 'waiting'}. ${counts.cooking} cooking, ${counts.served} served, ${counts.failed} sent back.`

    if (e.surface === 'terminal') {
      const { Box, Text } = $.ui.resolve(e)

      return (
        <Box flexDirection="column">
          <Text>{headline}</Text>
          {atTheStoves(cooks).map(cook => (
            <Text>
              cooking {cook.name} ({cook.type}, {cook.model}) {cook.tool}
            </Text>
          ))}
          {atTheTables(cooks).map(cook => (
            <Text dimColor>
              {cook.status} {cook.name} ({cook.type}, {cook.model})
            </Text>
          ))}
        </Box>
      )
    }

    const { Box, Svg } = $.ui.resolve(e)
    const columns = e.props.bodyColumns
    const rows = e.props.scroll.bodyRows
    const fit = fitTo(columns, rows)
    const whole = kitchenSvg(now, chef, cooks, fit.room)
    const isOver = whole.length > PICTURE_BUDGET
    const picture = isOver ? kitchenSvg(now, chef, cooks, fit.short) : whole
    const height = isOver && fit.width === undefined ? drawnHeight(fit.short, fit.paneWidth) : fit.height
    const size = fit.width === undefined ? { height } : { height, width: fit.width }

    return (
      <Box flexDirection="column">
        <Svg source={picture} alt={headline} {...size} isInteractive />
      </Box>
    )
  })
}
