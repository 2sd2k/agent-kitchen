import { events } from './events.mts'
import type { Host } from './events.mts'

// Command hooks run from the project under observation. Use absolute paths
// so a project cannot shadow the local Node executable or kitchen script.
const quote = (path: string) => "'" + path.replaceAll("'", "'\\''") + "'"

export function config(host: Host, script: string) {
  const base = [quote(process.execPath), quote(script), 'hook', host].join(' ')
  const hooks = Object.fromEntries(events[host].map(event => {
    const command = base + " " + event
    const entry = host === 'codex' ? { hooks: [{ type: 'command', command }] } : { command }
    return [event, [entry]]
  }))
  return host === 'cursor' ? { version: 1, hooks } : { hooks }
}

// Only run for an explicit init command. Never replace an existing hooks file.
export async function initialize(host: Host, script: string, directory: string) {
  const { mkdir, writeFile } = await import('node:fs/promises')
  const { join } = await import('node:path')
  const folder = join(directory, '.' + host)
  await mkdir(folder, { recursive: true })
  const path = join(folder, 'hooks.json')
  await writeFile(path, JSON.stringify(config(host, script), null, 2) + '\n', { flag: 'wx' })
  return path
}
