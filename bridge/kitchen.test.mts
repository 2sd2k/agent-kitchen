import { mkdtemp, readFile, rm } from "node:fs/promises"
import { resolve } from "node:path"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawnSync } from 'node:child_process'
import { ticket, reply, events } from './events.mts'
import { config, initialize } from './config.mts'
import { createRooms } from './rooms.mts'
import { kitchen } from './server.mts'
import { ADDRESS } from './address.mts'
import { drawKitchen } from './drawing.mts'
import { NARROW, MIDDLE, WIDE, widthOf } from '../hooks/pixels.ts'
import type { Cook } from '../types/index.d.ts'

const start = { session_id: 'sessionA', hook_event_name: 'SubagentStart', agent_id: 'a', agent_type: 'reviewer' }
const worker = { conversation_id: 'sessionA', hook_event_name: 'subagentStart', subagent_type: 'explore', subagent_id: 'b', task: 'private task' }
const at = 1000000

test('Codex separates agent and chef tools, reports once, and keeps sessions isolated', () => {
  const rooms = createRooms()
  const event = ticket('codex', start)!
  rooms.accept(event, at)
  rooms.accept(ticket('codex', { ...start, hook_event_name: 'PreToolUse', tool_name: 'mcp__tools__lookup' })!, at)
  rooms.accept(ticket('codex', { session_id: start.session_id, hook_event_name: 'PreToolUse', tool_name: 'Bash' })!, at)
  const now = rooms.snapshot(event.room)
  assert.equal(now.cooks[0]?.tool, 'lookup')
  assert.equal(now.chef.tool, 'Bash')
  const done = ticket('codex', { ...start, hook_event_name: 'SubagentStop' })!
  rooms.accept(done, at + 1)
  rooms.accept(done, at + 2)
  rooms.accept(ticket('cursor', worker)!, at)
  const later = rooms.snapshot(event.room)
  assert.equal(later.cooks[0]?.status, 'served')
  assert.equal(later.cooks[0]?.endedAt, at + 1)
  assert.equal(later.keys.length, 2)
  assert.equal(rooms.snapshot('').cooks[0]?.status, 'cooking')
})

test('Cursor can match parallel workers in reverse order when stops lack IDs', () => {
  const rooms = createRooms()
  const first = ticket('cursor', { ...worker, parent_conversation_id: 'sessionA', conversation_id: 'child' })!
  assert.equal(first.room, ticket('cursor', worker)!.room)
  rooms.accept(first, at)
  rooms.accept(ticket('cursor', { ...worker, subagent_id: 'c', task: 'other' })!, at)
  const stop = { ...worker, hook_event_name: 'subagentStop', subagent_id: undefined }
  rooms.accept(ticket('cursor', { ...stop, status: 'error', task: 'other' })!, at + 2)
  rooms.accept(ticket('cursor', { ...stop, status: 'aborted' })!, at + 3)
  assert.deepEqual(rooms.snapshot('').cooks.map(c => c.status), ['stopped', 'burnt'])
})

test('session end clears unfinished orders, ordinary turn stop leaves them running', () => {
  const rooms = createRooms()
  rooms.accept(ticket('codex', start)!, at)
  for (const hook_event_name of ['Stop', 'SessionEnd']) {
    rooms.accept(ticket('codex', { session_id: start.session_id, hook_event_name })!, at)
    assert.equal(rooms.snapshot('').cooks[0]?.status, hook_event_name === 'Stop' ? 'cooking' : 'stopped')
  }
})

test('only configured events and display metadata pass through', () => {
  const event = ticket('cursor', { ...worker, user_email: 'private', transcript_path: 'private', tool_input: 'private' })
  assert.doesNotMatch(JSON.stringify(event), /private|sessionA/)
  assert.equal(ticket('cursor', start), undefined)
  assert.equal(ticket('codex', { ...start, session_id: undefined }), undefined)
  assert.deepEqual(reply('cursor', 'subagentStart'), { permission: 'allow' })
  assert.deepEqual(reply('cursor', 'beforeSubmitPrompt'), { continue: true })
  assert.deepEqual(reply('codex', 'SubagentStop'), {})
  for (const host of ['codex', 'cursor'] as const) {
    const result = config(host, '/tmp/a b/kitchen.mts')
    assert.deepEqual(Object.keys(result.hooks), events[host])
    const cli = spawnSync(process.execPath, ['bridge/kitchen.mts', 'config', host], { encoding: 'utf8' })
    assert.equal(cli.status, 0)
    assert.deepEqual(Object.keys(JSON.parse(cli.stdout).hooks), events[host])
  }
})

test('the live viewer uses the shared SVG and rejects foreign origins', async t => {
  const server = kitchen().listen(0, ADDRESS)
  t.after(() => { server.close() })
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const url = 'http://' + ADDRESS + ':' + address.port
  const headers = { 'x-agent-kitchen': '1', 'content-type': 'application/json' }
  const input = ticket('codex', { ...start, agent_type: '<text>&' })
  const post = { method: 'POST', headers, body: JSON.stringify(input) }
  const denied = await fetch(url + '/event', { ...post, headers: { ...headers, origin: 'https://example.org' } })
  assert.equal(denied.status, 403)
  assert.equal((await fetch(url + '/event', { ...post, body: '{}' })).status, 400)
  assert.equal((await fetch(url + '/event', post)).status, 204)
  const view = await (await fetch(url + '/view?w=640&h=840')).json()
  assert.match(view.picture, /&lt;text&gt;&amp;/)
  assert.match(view.summary, /1 cooking/)
  assert.equal((await fetch(url + '/?room=' + input?.room)).status, 200)
  assert.match(await (await fetch(url + '/viewer.js')).text(), /refresh/)
})

test('worst-case full rooms stay under the picture limit', () => {
  const long = '"'.repeat(80)
  const cooks: Cook[] = Array.from({ length: 40 }, (_, i) => ({
    id: String(i), tool: long, name: long, model: 'opus', type: 'test',
    startedAt: 1, endedAt: i < 16 ? 0 : at, status: i < 16 ? 'cooking' : 'burnt',
  }))
  for (const layout of [NARROW, MIDDLE, WIDE]) {
    const { picture } = drawKitchen(at, { isBusy: true, tool: long }, cooks, widthOf(layout), layout.maxH)
    console.log('Full SVG', widthOf(layout), layout.maxH, picture.length)
    assert.ok(picture.length < 131072)
    assert.match(picture, /begin="-/)
  }
})

test('init refuses to replace existing hook configuration', async t => {
  const dir = await mkdtemp(resolve('kitchen-check-'))
  t.after(() => rm(dir, { recursive: true }))
  for (const host of ['codex', 'cursor'] as const) {
    const path = await initialize(host, '/tmp/example kitchen.mts', dir)
    const before = await readFile(path, 'utf8')
    await assert.rejects(initialize(host, '/other.mts', dir), { code: 'EEXIST' })
    assert.equal(await readFile(path, 'utf8'), before)
  }
})
