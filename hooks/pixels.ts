import type { Cook } from '../types'
import { PLATFORM_COLOR } from './shared'

// The drawing kit: sizes, palette, and the small SVG pieces every part of the
// restaurant is built from. Every motion is a SMIL animation whose `begin` is
// set back by the current time (`at`), so a redraw continues each loop where
// it was and never restarts it.

export const P = 3 // one sprite pixel, in SVG units
export const HUD = 44
export const WALL = 80 // the back wall ends and the floor starts here
export const PASS_W = 24
export const H_MIN = 540 // the shortest room: three rows of stoves, two of tables

// A row of stoves or tables: where the first one starts, how tall one is with
// its name plate, the least distance between rows, and the floor kept free
// below the last row (the prep counter; the front of house).
export const STOVE = { left: 8, step: 114, top: 88, block: 118, pitch: 134, below: 66 }
export const TABLE = { step: 148, top: 106, block: 102, pitch: 192, below: 140, w: 104 }
const KITCHEN_MARGIN = 10
const CORRIDOR = 78 // from the pass to the first table: the head chef's walk

/**
 * How many stoves and tables stand side by side, and the tallest such a room
 * may be drawn: a taller one would not fit in what a picture may hold.
 */
export type Layout = { stoveCols: number; tableCols: number; maxH: number }
export const NARROW: Layout = { stoveCols: 1, tableCols: 2, maxH: 1300 }
export const MIDDLE: Layout = { stoveCols: 2, tableCols: 2, maxH: 1050 }
export const WIDE: Layout = { stoveCols: 2, tableCols: 3, maxH: 880 }

/** A room of one size: where its pass, stoves and tables stand. */
export type Room = { w: number; h: number; passX: number; stoveXs: number[]; stoveYs: number[]; tableXs: number[]; tableYs: number[] }

export const INK = '#fff6e6'
export const DARK = '#2b1d2e'
export const DIM = '#b9a9c4'
export const OK = '#7be08f'
export const BAD = '#ff6b6b'
export const HOT = '#ffd166'
export const WOOD = '#7a4a24'
export const STEEL = '#aab2c5'
export const LEAF = '#3f8a4a'
export const LEAF_LIGHT = '#5fb86a'
export const FONT = 'ui-monospace,Menlo,Consolas,monospace'
export const HAIR = ['#5b3a21', '#1f1a2e', '#c9772e', '#e6d27a', '#8a8fa3', '#b04a5a', '#3d7a6a']
export const SKIN = ['#f2c9a0', '#e0a878', '#b9794c', '#8a5636', '#f7dcc0']
export const FOOD = ['#e2513a', '#f0a83a', '#6fbf5a', '#d98ad0', '#f2e07a', '#c96a3a']
const MODEL_INK: Record<string, string> = { haiku: '#3fd0c0', sonnet: '#ff9f43', opus: '#a78bfa', fable: '#ff6fcf' }

export type Look = { hair: string; skin: string; shirt: string; pants: string; hat?: 'toque' | 'cap'; isBack?: boolean }
export type Motion = 'walk' | 'work' | 'still'

export const cookInk = (cook: Cook): string =>
  cook.platform ? PLATFORM_COLOR[cook.platform] : MODEL_INK[cook.model] ?? '#8fb4ff'

export const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i)

/** As many rows as fit between the wall and the floor kept free, spread evenly. */
const rows = (row: { top: number; block: number; pitch: number; below: number }, h: number): number[] => {
  const span = h - row.below - row.block - row.top
  const count = Math.floor(span / row.pitch) + 1
  const gap = count > 1 ? span / (count - 1) : 0
  return range(count).map(i => Math.round(row.top + i * gap))
}

const passOf = (layout: Layout): number => layout.stoveCols * STOVE.step + KITCHEN_MARGIN

/** The width, in drawing units, of a room laid out this way. */
export const widthOf = (layout: Layout): number => passOf(layout) + CORRIDOR + layout.tableCols * TABLE.step

/** The room of this layout, `h` units tall (held between the shortest and its tallest). */
export const roomFor = (layout: Layout, h: number): Room => {
  const height = Math.min(layout.maxH, Math.max(H_MIN, Math.round(h)))
  const passX = passOf(layout)
  return {
    w: widthOf(layout),
    h: height,
    passX,
    stoveXs: range(layout.stoveCols).map(i => STOVE.left + i * STOVE.step),
    stoveYs: rows(STOVE, height),
    tableXs: range(layout.tableCols).map(i => passX + CORRIDOR + i * TABLE.step),
    tableYs: rows(TABLE, height),
  }
}

export const of = (list: readonly string[], n: number): string => list[Math.abs(n) % list.length] ?? ''

export const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export const clip = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max - 1)}…` : s)

export const ago = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`
}

/** A stable small number from an id, to pick hair, skin and food. */
export const pick = (id: string, salt: number): number => {
  let n = salt * 31
  for (let i = 0; i < id.length; i++) n = (n * 33 + id.charCodeAt(i)) % 9973
  return n
}

/** A `begin` that puts a loop of `dur` seconds where it would be had it run since time zero. */
export const at = (now: number, dur: number, offset = 0): string => `-${(((now / 1000 + offset) % dur) + dur).toFixed(2)}s`

export const box = (x: number, y: number, w: number, h: number, fill: string, inner = '', extra = ''): string =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${extra}${inner ? `>${inner}</rect>` : '/>'}`

export const label = (x: number, y: number, s: string, size: number, fill: string, weight = 400, anchor = 'middle'): string =>
  `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${esc(s)}</text>`

/** Two frames, switched without easing: the pixel-art step. */
export const step = (attribute: string, a: number, b: number, dur: number, begin: string): string =>
  `<animate attributeName="${attribute}" values="${a};${b}" calcMode="discrete" dur="${dur}s" begin="${begin}" repeatCount="indefinite"/>`

/** There and back, eased by the engine. */
export const glide = (attribute: string, a: number, b: number, dur: number, begin: string): string =>
  `<animate attributeName="${attribute}" values="${a};${b};${a}" dur="${dur}s" begin="${begin}" repeatCount="indefinite"/>`

export const slide = (now: number, dx: number, dy: number, dur: number, offset: number): string =>
  `<animateTransform attributeName="transform" type="translate" values="0 0;${dx} ${dy};0 0" dur="${dur}s" begin="${at(now, dur, offset)}" repeatCount="indefinite"/>`

export const bob = (now: number, dur: number, offset: number): string =>
  `<animateTransform attributeName="transform" type="translate" values="0 0;0 2" calcMode="discrete" dur="${dur}s" begin="${at(now, dur, offset)}" repeatCount="indefinite"/>`

export const swing = (now: number, cx: number, cy: number, deg: number, dur: number, offset: number): string =>
  `<animateTransform attributeName="transform" type="rotate" values="${-deg} ${cx} ${cy};${deg} ${cx} ${cy};${-deg} ${cx} ${cy}" dur="${dur}s" begin="${at(now, dur, offset)}" repeatCount="indefinite"/>`

/** A 12 by 17 pixel person, seen from the front or (isBack) from behind. */
export const sprite = (now: number, x: number, y: number, look: Look, motion: Motion, seed: number): string => {
  const u = (gx: number, gy: number, w: number, h: number, fill: string, inner = ''): string =>
    box(x + gx * P, y + gy * P, w * P, h * P, fill, inner)
  const walk = at(now, 0.4, seed * 0.07)
  const legA = motion === 'walk' ? step('height', 3 * P, 2 * P, 0.4, walk) : ''
  const legB = motion === 'walk' ? step('height', 2 * P, 3 * P, 0.4, walk) : ''
  const arm = motion === 'work' ? step('height', 4 * P, 2 * P, 0.3, at(now, 0.3, seed * 0.05)) : ''
  const head = look.isBack
    ? u(2, 3, 8, 6, look.skin) + u(1, 2, 10, 6, look.hair)
    : u(2, 3, 8, 6, look.skin) + u(2, 2, 8, 2, look.hair) + u(1, 3, 1, 3, look.hair) + u(10, 3, 1, 3, look.hair) + u(4, 6, 1, 2, DARK) + u(7, 6, 1, 2, DARK)
  const hat =
    look.hat === 'toque'
      ? u(2, -2, 8, 4, '#ffffff') + u(1, -4, 10, 3, '#ffffff') + u(2, 1, 8, 1, '#d9d9e6')
      : look.hat === 'cap'
        ? u(2, 1, 8, 2, '#ffffff')
        : ''
  return `<ellipse cx="${x + 6 * P}" cy="${y + 17 * P}" rx="${5 * P}" ry="${1.5 * P}" fill="#000000" opacity="0.22"/>
${u(2, 14, 3, 3, look.pants, legA)}${u(7, 14, 3, 3, look.pants, legB)}${u(2, 9, 8, 5, look.shirt)}${u(0, 9, 2, 4, look.shirt)}${u(10, 9, 2, 4, look.shirt, arm)}${head}${hat}`
}

/** Head and shoulders of someone seated, nodding over the plate. */
export const diner = (now: number, x: number, y: number, seed: number): string =>
  `<g>${bob(now, 0.8, seed * 0.17)}${box(x, y + 15, 24, 12, of(FOOD, seed * 5))}${box(x + 3, y + 3, 18, 14, of(SKIN, seed * 3))}${box(x + 3, y, 18, 7, of(HAIR, seed))}</g>`

export const steam = (now: number, x: number, y: number): string =>
  range(3)
    .map(i => {
      const begin = at(now, 1.8, i * 0.6)
      return box(x + (i - 1) * 6, y, 4, 4, '#ffffff', `<animate attributeName="y" values="${y};${y - 22}" dur="1.8s" begin="${begin}" repeatCount="indefinite"/><animate attributeName="opacity" values="0.8;0" dur="1.8s" begin="${begin}" repeatCount="indefinite"/>`, ' opacity="0"')
    })
    .join('')

/** A potted bush that sways one pixel. */
export const plant = (now: number, x: number, y: number, seed: number): string =>
  `${box(x, y + 14, 16, 12, '#b5673a')}${box(x - 2, y + 12, 20, 4, '#8f4e2b')}<g>${bob(now, 1.6, seed * 0.5)}${box(x - 4, y, 24, 14, LEAF, '', ' rx="6"')}${box(x + 2, y - 6, 12, 10, LEAF_LIGHT, '', ' rx="5"')}</g>`

/** A small flower in a pot. */
export const flower = (now: number, x: number, y: number, seed: number): string =>
  `${box(x, y + 8, 10, 8, '#b5673a')}${box(x + 4, y + 2, 2, 6, LEAF)}<g>${bob(now, 1.2, seed * 0.3)}${box(x + 1, y - 4, 8, 8, '#ffffff', '', ' rx="3"')}${box(x + 4, y - 1, 2, 2, HOT)}</g>`
