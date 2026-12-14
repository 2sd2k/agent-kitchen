import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { drawKitchen, summary } from './drawing.mts'
import { createRooms } from './rooms.mts'
import { mount, page } from './viewer.mts'
import { isTicket } from './events.mts'

import { isPlatform, PLATFORM_LABEL } from '../hooks/shared.ts'
import { ADDRESS } from './address.mts'
const ID_LENGTH = 6
const EVENT_BYTES = 4096
const SYNC_BYTES = 256 * 1024
const DEFAULT_WIDTH = 720
const DEFAULT_HEIGHT = 840
const MAX_DIMENSION = 8192

async function receive(req: IncomingMessage, limit: number): Promise<unknown> {
  if (req.headers['content-type'] !== 'application/json' || req.headers['x-agent-kitchen'] !== '1') return
  let body = ''
  for await (const part of req.setEncoding('utf8')) {
    body += part
    if (Buffer.byteLength(body) > limit) return
  }
  return JSON.parse(body)
}

function send(res: ServerResponse, type: string, body: string) {
  res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' })
  res.end(body)
}

const dimension = (value: string | null, fallback: number) =>
  Math.min(MAX_DIMENSION, Math.max(1, Math.round(Number(value) || fallback)))

export function kitchen() {
  const rooms = createRooms()
  return createServer(async (req, res) => {
    const reject = (status: number) => { res.writeHead(status); res.end() }
    const host = ADDRESS + ':' + req.socket.localPort
    const origin = 'http://' + host
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== origin)) return reject(403)
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src blob:; connect-src 'self'; frame-ancestors 'none'")
    if (req.method === 'POST' && (req.url === '/event' || req.url === '/sync')) {
      try {
        if (req.url === '/sync') {
          const peers = rooms.sync(await receive(req, SYNC_BYTES), Date.now())
          if (!peers) return reject(400)
          return send(res, 'application/json', JSON.stringify(peers))
        }
        const event = await receive(req, EVENT_BYTES)
        if (!isTicket(event)) return reject(400)
        rooms.accept(event, Date.now())
        res.writeHead(204)
        res.end()
      } catch { reject(400) }
      return
    }
    if (req.method !== 'GET') return reject(405)
    if (req.url === '/' || req.url?.startsWith('/?')) return send(res, 'text/html', page)
    if (req.url === '/viewer.js') return send(res, 'text/javascript', '(' + mount.toString() + ')()')
    if (!req.url?.startsWith('/view?')) return reject(404)
    const search = new URLSearchParams(req.url.slice('/view?'.length))
    const { keys, selected, chef, cooks } = rooms.snapshot(search.get('room') ?? 'all')
    const width = dimension(search.get('w'), DEFAULT_WIDTH)
    const height = dimension(search.get('h'), DEFAULT_HEIGHT)
    const { picture } = drawKitchen(Date.now(), chef, cooks, width, height)
    const counts = summary(cooks)
    const title = selected === 'all' ? 'All agents' : isPlatform(selected) ? PLATFORM_LABEL[selected]
      : selected?.slice(0, selected.indexOf('-') + 1 + ID_LENGTH)
    const status = title && keys.length ? [title, counts.cooking + ' cooking', counts.served + ' served', counts.failed + ' sent back'].join(' · ')
      : 'Waiting for Claude, Codex or Cursor'
    send(res, 'application/json', JSON.stringify({ keys, summary: status, picture }))
  })
}
