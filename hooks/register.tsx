import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Chef, Cook } from '../types'
import { modelName, patchCook, REPORT_STATUS, toolLabel, withCook } from './team'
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
    const { picture, size } = drawKitchen(now, chef, cooks, columns * CELL_PX.width, rows * CELL_PX.height)

    return (
      <Box flexDirection="column">
        <Svg source={picture} alt={headline} {...size} isInteractive />
      </Box>
    )
  })
}
