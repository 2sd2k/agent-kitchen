import { config, initialize } from './config.mts'
import { ticket, reply } from './events.mts'
import type { Host, Ticket } from './events.mts'
import { ADDRESS, PORT } from './address.mts'

const MAX_INPUT = 8 * 1024 * 1024
const HOOK_TIMEOUT_MS = 500
const origin = 'http://' + ADDRESS + ':' + PORT

async function forward(event: Ticket) {
  await fetch(origin + '/event', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-agent-kitchen': '1' },
    signal: AbortSignal.timeout(HOOK_TIMEOUT_MS),
    redirect: 'error',
    body: JSON.stringify(event),
  })
}

async function hook(host: Host) {
  let name: unknown = process.argv[4]
  try {
    let input = ''
    let oversized = false
    for await (const chunk of process.stdin.setEncoding('utf8')) {
      if (input.length + chunk.length > MAX_INPUT) oversized = true
      if (!oversized) input += chunk
    }
    if (oversized) return
    const payload = JSON.parse(input)
    name = payload.hook_event_name ?? name
    const event = ticket(host, payload)
    if (event) await forward(event)
  } catch {
    // Watching is optional. Never print host payloads or fail a turn if the
    // viewer is offline, a hook was truncated, or input was malformed.
  } finally {
    process.stdout.write(JSON.stringify(reply(host, name)) + '\n')
  }
}

const [, , mode, host] = process.argv
if (mode === 'serve') {
  const { kitchen } = await import('./server.mts')
  const server = kitchen()
  server.on('error', error => { console.error(error.message); process.exitCode = 1 })
  server.listen(PORT, ADDRESS, () => console.log('Agent Kitchen · ' + origin))
} else if ((host === 'codex' || host === 'cursor') && mode === 'init') {
  try {
    console.log(await initialize(host, import.meta.filename, process.cwd()))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    console.error('Hooks already exist. Use config ' + host + ' and merge the entries manually.')
    process.exitCode = 1
  }
} else if ((host === 'codex' || host === 'cursor') && mode === 'config') {
  console.log(JSON.stringify(config(host, import.meta.filename), null, 2))
} else if ((host === 'codex' || host === 'cursor') && mode === 'hook') {
  await hook(host)
} else {
  console.error('Usage: node bridge/kitchen.mts serve | (init|config) (codex|cursor)')
  process.exitCode = 1
}
