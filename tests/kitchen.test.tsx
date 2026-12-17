import { expect, mock, test } from 'claude-code/testing'

const PANE = {
  plugin: 'agent-kitchen',
  component: 'Pane',
  requestId: 'agent-kitchen',
  props: {
    title: 'Kitchen',
    isFocused: false,
    bodyColumns: 80,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const PROVIDER = { plugin: 'engine', tier: 'core' } as const

test('a subagent takes a stove, then its report plates the dish', async ($, on) => {
  // Nothing sits beneath the plugin: each hook here stands for the engine.
  on('command.register', () => ({ value: { command: 'kitchen' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('clock.now', () => ({ value: 1_000_000 }))
  on('agent.spawn', () => ({ model: 'claude-sonnet-5-5', agentId: 'cook-1' }))
  on('agent.report', (_, e) => ({ text: e.text }))
  on('tool.call', () => ({ result: {} }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.agent.spawn({
    tool_use_id: 'call-1',
    prompt: 'fix it',
    description: 'Fix the toast',
    subagentType: 'general-purpose',
    provider: PROVIDER,
    parentModel: 'claude-fable-5-2',
    background: false,
    fork: false,
  })
  await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'cook-1' })
  await $.tool.call({ tool: 'Read', file_path: '/x' })

  const cooking = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await cooking.find({ type: 'Text', text: /Head chef/ }))?.text).toMatch(/on Read\. 1 cooking, 0 served/)
  expect((await cooking.find({ type: 'Text', text: /Fix the toast/ }))?.text).toBe(
    'cooking Fix the toast (general-purpose, sonnet) Bash',
  )
  await cooking.unmount()

  await $.agent.report({
    agentId: 'cook-1',
    subagentType: 'general-purpose',
    provider: PROVIDER,
    status: 'completed',
    text: 'done',
  })

  const served = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await served.find({ type: 'Text', text: /Fix the toast/ }))?.text).toBe(
    'served Fix the toast (general-purpose, sonnet)',
  )
  await served.unmount()

  // The desktop draws the same state as one picture.
  const picture = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // A pane 80 by 30 cells: the picture takes the slot's width (it names none)
  // and the pane's height, 30 rows at 20 px.
  const fitted = (await picture.find({ type: 'Svg' }))?.props
  expect(fitted).toMatchObject({ height: 600 })
  expect(fitted?.width).toBeUndefined()
  await picture.unmount()

  // A pane far wider than tall: the shortest room, as wide as its height allows.
  const wide = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 200 }, surface: 'desktop' })
  expect((await wide.find({ type: 'Svg' }))?.props).toMatchObject({ height: 600, width: 844 })
  await wide.unmount()
})

test('a failed run is a burnt dish', async ($, on) => {
  on('clock.now', () => ({ value: 2_000_000 }))
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'cook-2' }))
  on('agent.report', (_, e) => ({ text: e.text }))

  await $.agent.spawn({
    tool_use_id: 'call-2',
    prompt: 'lint',
    description: 'Lint sweep',
    subagentType: 'general-purpose',
    provider: PROVIDER,
    parentModel: 'claude-fable-5-2',
    background: false,
    fork: false,
  })
  await $.agent.report({
    agentId: 'cook-2',
    subagentType: 'general-purpose',
    provider: PROVIDER,
    status: 'failed',
    text: '',
  })

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /Lint sweep/ }))?.text).toBe('burnt Lint sweep (general-purpose, haiku)')
  await ui.unmount()
})

test('a long-running cook survives a rush of completed orders', async ($, on) => {
  const rush = 41
  on('clock.now', () => ({ value: 3_000_000 }))
  on('agent.spawn', (_, e) => ({ model: 'claude-sonnet', agentId: e.tool_use_id }))
  on('agent.report', (_, e) => ({ text: e.text }))
  for (let i = 0; i <= rush; i++) {
    const id = 'cook-' + i
    await $.agent.spawn({
      tool_use_id: id, prompt: 'test', description: id, subagentType: 'general-purpose',
      provider: PROVIDER, parentModel: 'claude-sonnet', background: false, fork: false,
    })
    if (i > 0) {
      await $.agent.report({ agentId: id, subagentType: 'general-purpose', provider: PROVIDER, status: 'completed', text: '' })
    }
  }
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /Head chef/ }))?.text).toMatch(/1 cooking, 40 served/)
  expect((await ui.find({ type: 'Text', text: /cooking cook-0/ }))?.text).toMatch(/cook-0/)
  await ui.unmount()
})

test('sync is opt-in, exchanges display data only, and leaves cleanly', async ($, on) => {
  const clock = mock.clock(on, { now: 1000 })
  const requests: string[] = []
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('agent.spawn', () => ({ model: 'claude-sonnet', agentId: 'private-identifier' }))
  on('http.fetch', (_, e) => {
    requests.push(String(e.init?.body))
    const peer = {
      id: 'codex-abc:123', platform: 'codex', name: 'Explorer', model: 'gpt', type: 'worker',
      status: 'cooking', startedAt: 900, endedAt: 0, tool: 'Read',
    }
    return { value: { status: 200, ok: true, headers: {}, text: JSON.stringify({
      chef: { tool: '', isBusy: false }, cooks: [peer],
    }) } }
  })
  await $.agent.spawn({
    tool_use_id: 'call-a', prompt: 'private-prompt', description: 'private-description',
    subagentType: 'reviewer', provider: PROVIDER, parentModel: 'claude-sonnet', background: false, fork: false,
  })
  const run = (args: string) => $.command.run({
    command: 'kitchen', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 },
  })
  await run('')
  expect(requests.length).toBe(0)
  const synced = await run('all')
  expect(synced.text).toMatch(/synced/)
  expect(requests.length).toBe(1)
  expect(requests[0]).toMatch(/reviewer/)
  expect(requests[0]?.includes('private-')).toBe(false)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /Head chef/ }))?.text).toMatch(/2 cooking/)
  await ui.unmount()
  await clock.advance(1600)
  expect(requests.length).toBe(2)
  expect(requests[1]?.includes('Explorer')).toBe(false)
  await run('local')
  expect(requests[2]).toMatch(/"leave":true/)
  await clock.advance(6000)
  expect(requests.length).toBe(3)
  const local = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await local.find({ type: 'Text', text: /Head chef/ }))?.text).toMatch(/1 cooking/)
  await local.unmount()
})

test('Claude falls back to its own pane when the viewer is offline and reconnects', async ($, on) => {
  const clock = mock.clock(on)
  let online = false
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('http.fetch', () => ({ value: {
    ok: online, status: online ? 200 : 503, headers: {},
    text: JSON.stringify({ cooks: [], chef: { isBusy: false, tool: '' } }),
  } }))
  const run = (args: string) => $.command.run({
    command: 'kitchen', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 },
  })
  const answer = await run('cursor')
  expect(answer.text).toMatch(/Retrying/)
  const offline = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await offline.find({ type: 'Svg' }))?.props.source).toMatch(/KITCHEN · OFFLINE/)
  await offline.unmount()
  online = true
  await clock.advance(5100)
  const synced = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await synced.find({ type: 'Svg' }))?.props.source).toMatch(/KITCHEN · CURSOR/)
  await synced.unmount()
  await run('local')
})

test('a poll that brings back the same kitchen writes nothing, so the pane is not redrawn', async ($, on) => {
  const clock = mock.clock(on, { now: 1000 })
  let polls = 0
  let tool = 'Read'
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('http.fetch', () => {
    polls++
    const peer = {
      id: 'codex-abc:123', platform: 'codex', name: 'Explorer', model: 'gpt', type: 'worker',
      status: 'cooking', startedAt: 900, endedAt: 0, tool,
    }
    return { value: { status: 200, ok: true, headers: {}, text: JSON.stringify({
      chef: { tool: '', isBusy: false }, cooks: [peer],
    }) } }
  })
  let writes = 0
  on('state.set', { plugin: 'agent-kitchen', key: 'link' }, (_, e, next) => {
    writes++
    return next(e)
  })
  await $.command.run({
    command: 'kitchen', args: 'all', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 },
  })
  const afterConnect = writes
  await clock.advance(1600)
  await clock.advance(1600)
  await clock.advance(1600)
  expect(polls).toBe(4)
  expect(writes).toBe(afterConnect)
  tool = 'Bash'
  await clock.advance(1600)
  expect(writes).toBe(afterConnect + 1)
  await $.command.run({
    command: 'kitchen', args: 'local', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 },
  })
})
