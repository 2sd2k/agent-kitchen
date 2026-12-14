// Set dressing and ambient life: everything in the restaurant that shows no
// data (floors, wall, plants, lamps, the aquarium, waiters, the cat). The wall
// alone reads data: one ticket per cook on the rail, and the chalkboard count.
// Every position comes from the room, so a room of any size is dressed.

import type { Cook } from '../types'
import {
  at, bob, box, DARK, diner, flower, glide, HAIR, HOT, HUD, label, LEAF, LEAF_LIGHT, modelInk, of, PASS_W, plant, range,
  SKIN, slide, sprite, steam, STEEL, step, swing, TABLE, WALL, WOOD,
} from './pixels'
import type { Look, Room } from './pixels'

const NIGHT_FROM = 19
const DAY_FROM = 6
const WALL_GAP = 6 // the least room between two things hung on the wall
const CRATES_FROM = 230 // a kitchen narrower than this has no room for crates

const floors = (room: Room): string => {
  const deep = room.h - WALL
  const planks = range(Math.ceil((room.w - room.passX) / 20)).map(i => {
    const x = room.passX + 2 + i * 20
    const tone = i % 3 === 0 ? '' : box(x, WALL, 20, deep, i % 3 === 1 ? '#bf7f42' : '#d1955a')
    return `${tone}${box(x, WALL, 1, deep, '#a56a34')}${box(x + 1, WALL + 20 + ((i * 97) % (deep - 40)), 19, 1, '#a56a34')}${box(x + 1, WALL + ((i * 53 + 180) % (deep - 20)), 19, 1, '#a56a34')}`
  })
  const checks = range(Math.ceil(deep / 68)).flatMap(r =>
    range(Math.ceil(room.passX / 68)).filter(c => (r + c) % 2 === 0).map(c => box(c * 68, WALL + r * 68, Math.min(68, room.passX - c * 68), 68, '#d6c9b0')),
  )
  return `${box(room.passX, WALL, room.w - room.passX, deep, '#c98a4b')}${planks.join('')}${box(0, WALL, room.passX, deep, '#e6dcc8')}${checks.join('')}`
}

const window_ = (now: number, x: number, isNight: boolean): string => {
  const sky = isNight
    ? `${box(x + 3, 51, 50, 22, '#1d2550')}${box(x + 38, 54, 8, 8, '#fff6c9', '', ' rx="4"')}${box(x + 10, 56, 2, 2, '#ffffff', step('opacity', 1, 0.2, 1.4, at(now, 1.4)))}${box(x + 22, 64, 2, 2, '#ffffff', step('opacity', 0.2, 1, 1.9, at(now, 1.9)))}`
    : `${box(x + 3, 51, 50, 22, '#8fd3ff')}${box(x + 12, 56, 18, 6, '#ffffff', glide('x', x + 8, x + 26, 14, at(now, 14)), ' rx="3"')}`
  return `${box(x, 48, 56, 28, '#f2e3c2')}${sky}${box(x + 27, 51, 2, 22, '#f2e3c2')}${box(x - 4, 48, 8, 28, '#b8324a')}${box(x + 52, 48, 8, 28, '#b8324a')}`
}

const wallClock = (now: number, cx: number, cy: number): string => {
  const d = new Date(now)
  const minutes = d.getMinutes() + d.getSeconds() / 60
  const hours = (d.getHours() % 12) + minutes / 60
  const hand = (len: number, turn: number, dur: number, width: number, ink: string): string =>
    `<line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - len}" stroke="${ink}" stroke-width="${width}"><animateTransform attributeName="transform" type="rotate" from="${(turn * 360).toFixed(1)} ${cx} ${cy}" to="${(turn * 360 + 360).toFixed(1)} ${cx} ${cy}" dur="${dur}s" repeatCount="indefinite"/></line>`
  return `<circle cx="${cx}" cy="${cy}" r="12" fill="${WOOD}"/><circle cx="${cx}" cy="${cy}" r="10" fill="#fff6e6"/>${hand(5, hours / 12, 43200, 2, DARK)}${hand(8, minutes / 60, 3600, 1.5, DARK)}${hand(9, d.getSeconds() / 60, 60, 1, '#e2513a')}`
}

const aquarium = (now: number, x: number): string => {
  const fish = (y: number, ink: string, dur: number, offset: number): string =>
    box(x + 6, y, 7, 4, ink, glide('x', x + 6, x + 60, dur, at(now, dur, offset)), ' rx="1"')
  const bubble = (dx: number, offset: number): string =>
    box(x + dx, 68, 2, 2, '#d9f3ff', `<animate attributeName="y" values="70;52" dur="2.2s" begin="${at(now, 2.2, offset)}" repeatCount="indefinite"/>`)
  return `${box(x - 2, 47, 80, 30, '#5a6072')}${box(x, 49, 76, 26, '#2f8fbf')}${box(x, 71, 76, 4, '#e6d27a')}${box(x + 8, 62, 3, 10, LEAF_LIGHT)}${box(x + 58, 58, 3, 14, LEAF)}${fish(54, '#ff9f43', 9, 0)}${fish(61, '#ff6fcf', 13, 4)}${fish(66, HOT, 7, 2)}${bubble(20, 0)}${bubble(44, 1.1)}`
}

const chalkboard = (x: number, served: number, failed: number): string =>
  `${box(x, 48, 88, 28, '#6b4a2a')}${box(x + 3, 51, 82, 22, '#2f4a3c')}${label(x + 44, 62, `SERVED ${served}`, 9, '#f4f1e4', 700)}${label(x + 44, 71, failed > 0 ? `${failed} sent back` : 'today', 7, '#b9d2c2')}`

const openSign = (now: number, x: number): string =>
  `${box(x, 52, 50, 20, DARK, '', ' rx="3"')}<g>${label(x + 25, 67, 'OPEN', 12, '#ff6fcf', 700)}${step('opacity', 1, 0.55, 1.6, at(now, 1.6))}</g>`

/** The kitchen's rail: one ticket per cook at the stoves, then the hanging pans. */
const rail = (now: number, passX: number, cooking: readonly Cook[]): string => {
  const panXs = [passX - 54, passX - 34, passX - 16]
  const room = Math.max(0, Math.floor((panXs[0] ?? 0) / 26) - 1)
  const tickets = cooking.slice(0, room).map((cook, i) => {
    const x = 16 + i * 26
    return `<g>${swing(now, x + 8, 54, 4, 1.7, i * 0.4)}${box(x, 55, 16, 19, '#fff6e6')}${box(x, 55, 16, 4, modelInk(cook.model))}${box(x + 3, 63, 10, 1, '#b9a9c4')}${box(x + 3, 67, 7, 1, '#b9a9c4')}</g>`
  })
  const pans = panXs.map((x, i) => `<g>${swing(now, x + 1, 54, 5, 3.1, i * 0.9)}${box(x, 55, 2, 8, DARK)}${box(x - 5, 62, 12, 11, '#3b4262', '', ' rx="5"')}</g>`)
  return `${box(10, 52, passX - 20, 3, '#7d8496')}${tickets.join('')}${pans.join('')}`
}

type Hanging = { width: number; rank: number; draw: (x: number) => string }

/** Hangs on the wall as many of `things` as fit between two points, the lowest rank first, evenly spaced. */
const hang = (things: readonly Hanging[], left: number, right: number): string => {
  const kept = new Set<Hanging>()
  let used = 0
  for (const thing of [...things].sort((a, b) => a.rank - b.rank)) {
    if (used + thing.width + (kept.size + 2) * WALL_GAP <= right - left) {
      kept.add(thing)
      used += thing.width
    }
  }
  const gap = (right - left - used) / (kept.size + 1)
  let x = left + gap
  return things
    .filter(thing => kept.has(thing))
    .map(thing => {
      const drawn = thing.draw(Math.round(x))
      x += thing.width + gap
      return drawn
    })
    .join('')
}

const wall = (now: number, room: Room, cooking: readonly Cook[], served: number, failed: number): string => {
  const { passX, w } = room
  const hour = new Date(now).getHours()
  const isNight = hour >= NIGHT_FROM || hour < DAY_FROM
  const joints = range(4).flatMap(row => range(Math.ceil((w - passX) / 40)).map(k => box(passX + (row % 2 ? 20 : 0) + k * 40, HUD + row * 9, 1, 9, '#6f382c')))
  const courses = range(4).map(row => box(passX, HUD + row * 9, w - passX, 1, '#6f382c'))
  const tiles = range(Math.ceil(passX / 24)).map(i => box(i * 24, HUD, 1, WALL - HUD, '#b4c6ce')).concat([box(0, 62, passX, 1, '#b4c6ce')])
  const hung = hang(
    [
      { width: 64, rank: 2, draw: x => window_(now, x + 4, isNight) },
      { width: 88, rank: 0, draw: x => chalkboard(x, served, failed) },
      { width: 24, rank: 3, draw: x => wallClock(now, x + 12, 62) },
      { width: 64, rank: 5, draw: x => window_(now, x + 4, isNight) },
      { width: 80, rank: 1, draw: x => aquarium(now, x + 2) },
      { width: 50, rank: 4, draw: x => openSign(now, x) },
    ],
    passX + PASS_W + 8,
    w - 8,
  )
  return `${box(passX, HUD, w - passX, WALL - HUD, '#8a4a3a')}${courses.join('')}${joints.join('')}${box(0, HUD, passX, WALL - HUD, '#cfdde3')}${tiles.join('')}${rail(now, passX, cooking)}${hung}${box(0, WALL - 3, w, 3, DARK, '', ' opacity="0.35"')}`
}

const lamp = (now: number, cx: number, y: number, seed: number): string =>
  `<circle cx="${cx}" cy="${y + 6}" r="34" fill="${HOT}" opacity="0.14">${glide('opacity', 0.1, 0.2, 2.4, at(now, 2.4, seed))}</circle>${box(cx - 2, y + 10, 4, 28, '#3a2a3f')}${box(cx - 5, y + 36, 10, 4, '#3a2a3f')}${box(cx - 6, y, 12, 12, '#3a2a3f')}${box(cx - 4, y + 2, 8, 8, HOT, step('fill-opacity', 1, 0.8, 0.7, at(now, 0.7, seed)))}`

/** The hedge in the aisle below a row of tables, with a lamp between each two tables. */
const hedge = (now: number, room: Room, y: number, seed: number): string => {
  const left = (room.tableXs[0] ?? 0) - 4
  const width = (room.tableXs.at(-1) ?? 0) + TABLE.w + 32 - left
  const blooms = range(Math.round(width / 74)).map(i => `<g>${bob(now, 1.3, seed + i * 0.37)}${box(left + 28 + i * 74, y - 6, 7, 7, i % 2 ? '#ffd9ec' : '#ffffff', '', ' rx="3"')}${box(left + 30 + i * 74, y - 4, 3, 3, HOT)}</g>`)
  const leaves = range(Math.floor(width / 44)).map(i => box(left + 10 + i * 44, y + 8 + (i % 2) * 3, 4, 3, '#2f6f3a'))
  const lamps = room.tableXs.slice(0, -1).map((x, i) => lamp(now, x + TABLE.w + 22, y - 34, seed + i * 1.2))
  return `${box(left, y, width, 16, LEAF, '', ' rx="5"')}${box(left + 2, y, width - 4, 5, LEAF_LIGHT, '', ' rx="2"')}${leaves.join('')}${blooms.join('')}${lamps.join('')}`
}

/** Rugs, hedges, plants and the front of house (bench, host stand, mat, gramophone). */
const diningProps = (now: number, room: Room): string => {
  const { w, h, passX } = room
  const rugs = room.tableYs.flatMap((y, row) =>
    room.tableXs.map(x => `${box(x - 12, y + 2, TABLE.w + 24, 70, row % 2 ? '#2f5a7a' : '#8c3b4a', '', ' rx="4"')}${box(x - 8, y + 6, TABLE.w + 16, 62, row % 2 ? '#3c6e92' : '#a34b5c', '', ' rx="3"')}`),
  )
  const hedges = room.tableYs.slice(0, -1).map((y, row) => hedge(now, room, y + 114, row))
  const bench = `${box(w - 104, h - 40, 92, 22, WOOD, '', ' rx="3"')}${box(w - 104, h - 40, 92, 5, '#9a6233')}${diner(now, w - 98, h - 62, 3)}${diner(now, w - 68, h - 62, 6)}${diner(now, w - 38, h - 62, 1)}`
  const host = `${box(w - 144, h - 52, 22, 30, '#6b4a2a')}${box(w - 146, h - 54, 26, 5, '#9a6233')}${box(w - 141, h - 60, 16, 8, '#fff6e6')}${box(w - 134, h - 60, 1, 8, '#b9a9c4')}`
  const mat = `${box(w - 180, h - 16, 62, 16, '#b8324a', '', ' rx="2"')}${label(w - 149, h - 5, 'WELCOME', 7, '#ffd9ec', 700)}`
  const gx = passX + 76
  const notes = range(2).map(i => `<text x="${gx + 22 + i * 12}" y="${h - 54}" font-size="12" fill="${DARK}" opacity="0">♪<animate attributeName="y" values="${h - 52};${h - 82}" dur="2.8s" begin="${at(now, 2.8, i * 1.4)}" repeatCount="indefinite"/><animate attributeName="opacity" values="0.9;0" dur="2.8s" begin="${at(now, 2.8, i * 1.4)}" repeatCount="indefinite"/></text>`)
  const gramophone = `${box(gx, h - 34, 30, 20, '#6b4a2a')}${box(gx + 4, h - 40, 22, 6, DARK)}${box(gx + 16, h - 56, 20, 18, HOT, '', ' rx="9"')}${box(gx + 20, h - 52, 10, 10, '#c98a2b', '', ' rx="5"')}${notes.join('')}`
  return `${rugs.join('')}${hedges.join('')}${plant(now, w - 22, 90, 1)}${plant(now, w - 22, h - 130, 2)}${bench}${host}${mat}${gramophone}`
}

/** The serving counter between kitchen and dining room, with what waits on it. */
const passCounter = (now: number, room: Room): string => {
  const { h, passX } = room
  const items = range(Math.floor((h - 126) / 74) + 1).map(i => {
    const y = 96 + i * 74
    if (i % 3 === 0) return flower(now, passX + 7, y, i)
    if (i % 3 === 1) return `${box(passX + 3, y, 18, 12, '#ffffff', '', ' rx="5"')}${box(passX + 7, y + 3, 10, 6, i % 2 ? '#e2513a' : '#f0a83a', '', ' rx="2"')}${steam(now, passX + 10, y - 4)}`
    return `<g>${swing(now, passX + 12, y + 12, 8, 0.9, i)}${box(passX + 5, y + 2, 14, 10, HOT, '', ' rx="5"')}${box(passX + 10, y - 1, 4, 3, '#c98a2b')}</g>${box(passX + 3, y + 11, 18, 3, '#c98a2b')}`
  })
  return `${box(passX, WALL, PASS_W, h - WALL, WOOD)}${box(passX + 2, WALL, PASS_W - 4, h - WALL, '#9a6233')}${box(passX + 2, WALL, 3, h - WALL, '#b57a45')}${items.join('')}`
}

/** The prep counter along the kitchen's near wall, a sous-chef at it, and a mouse. */
const prepLine = (now: number, room: Room): string => {
  const { h, passX } = room
  const top = h - 28
  const hasCrates = passX >= CRATES_FROM
  const boardX = hasCrates ? 84 : 58
  const mouse = `<g><animateTransform attributeName="transform" type="translate" values="-20 0;-20 0;${passX + 12} 0" keyTimes="0;0.86;1" dur="13s" begin="${at(now, 13)}" repeatCount="indefinite"/>${box(0, top - 16, 9, 5, '#8a8fa3', '', ' rx="2"')}${box(-5, top - 13, 5, 1, '#d98ad0')}${box(7, top - 18, 2, 2, '#8a8fa3')}</g>`
  const sous: Look = { hair: '#c9772e', skin: '#e0a878', shirt: '#ffffff', pants: '#3b4262', hat: 'cap' }
  const drip = box(27, top + 2, 2, 3, '#bfe8ff', `<animate attributeName="y" values="${top};${top + 10}" dur="1.1s" begin="${at(now, 1.1)}" repeatCount="indefinite"/>`)
  const sink = `${box(8, top + 5, 40, 18, '#5a6072', '', ' rx="3"')}${box(12, top + 9, 32, 11, '#6fc3e6', '', ' rx="2"')}${box(26, top - 6, 4, 12, '#7d8496')}${drip}`
  const board = `${box(boardX, top + 6, 40, 16, '#d9a05b', '', ' rx="2"')}${box(boardX + 6, top + 10, 6, 4, '#6fbf5a')}${box(boardX + 14, top + 13, 5, 4, '#e2513a')}${box(boardX + 24, top + 9, 8, 3, '#f0a83a')}${box(boardX + 20, top + 15, 4, 3, '#6fbf5a')}`
  const crate = (x: number, ink: string): string =>
    `${box(x, top - 12, 38, 36, '#9a6233')}${box(x, top - 2, 38, 2, WOOD)}${box(x, top + 12, 38, 2, WOOD)}${range(4).map(i => box(x + 3 + i * 9, top - 18 + (i % 2) * 2, 8, 8, ink, '', ' rx="4"')).join('')}`
  const crates = hasCrates ? crate(passX - 88, '#e2513a') + crate(passX - 44, '#f0a83a') : ''
  return `${mouse}${sprite(now, boardX + 12, top - 40, sous, 'work', 4)}${box(0, top, passX, 28, STEEL)}${box(0, top, passX, 4, '#d5dae6')}${sink}${board}${crates}`
}

const cat = (now: number, room: Room): string => {
  const x = room.passX + 124
  const y = room.h - 24
  const walk = Math.max(20, room.w - 190 - x - 24)
  return `<g>${slide(now, walk, 0, 26, 3)}${box(x - 6, y - 6, 3, 9, '#f0a83a', step('height', 9, 5, 0.6, at(now, 0.6)))}${box(x, y, 18, 9, '#f0a83a', '', ' rx="3"')}${box(x + 13, y - 6, 10, 9, '#f0a83a', '', ' rx="2"')}${box(x + 13, y - 9, 3, 4, '#f0a83a')}${box(x + 20, y - 9, 3, 4, '#f0a83a')}${box(x + 16, y - 3, 1, 2, DARK)}${box(x + 20, y - 3, 1, 2, DARK)}${box(x + 2, y + 8, 3, 4, '#c9772e', step('height', 4, 2, 0.3, at(now, 0.3)))}${box(x + 12, y + 8, 3, 4, '#c9772e', step('height', 2, 4, 0.3, at(now, 0.3)))}</g>`
}

/** A waiter in each aisle, a guest strolling in, and the cat: decoration, not data. */
const walkers = (now: number, room: Room): string => {
  const left = room.passX + 68
  const right = room.w - 60
  const waiter = (y: number, seed: number): string => {
    const look: Look = { hair: of(HAIR, seed + 2), skin: of(SKIN, seed + 2), shirt: '#2f6f8a', pants: '#3b4262' }
    const x = seed % 2 ? right : left
    return `<g>${slide(now, seed % 2 ? left - right : right - left, 0, 17 + seed * 4, seed * 5)}${sprite(now, x, y, look, 'walk', seed + 2)}${box(x + 30, y + 30, 20, 9, WOOD)}${box(x + 33, y + 32, 4, 4, '#e2513a')}${box(x + 40, y + 32, 4, 4, '#f2e07a')}</g>`
  }
  const aisles = room.tableYs.slice(0, -1).map(y => y + 132).concat([room.h - 128])
  const guest: Look = { hair: '#b04a5a', skin: '#f7dcc0', shirt: '#d98ad0', pants: '#5b3a21' }
  const guestX = room.w - 200
  return `${aisles.map(waiter).join('')}<g>${slide(now, Math.min(-30, room.passX + 110 - guestX), 0, 30, 8)}${sprite(now, guestX, room.h - 74, guest, 'walk', 7)}</g>${cat(now, room)}`
}

/** Everything behind the stoves and tables. */
export const backdrop = (now: number, room: Room, cooking: readonly Cook[], served: number, failed: number): string =>
  `${floors(room)}${wall(now, room, cooking, served, failed)}${diningProps(now, room)}${passCounter(now, room)}`

/** Everything in front of them. */
export const foreground = (now: number, room: Room): string => `${prepLine(now, room)}${walkers(now, room)}`
