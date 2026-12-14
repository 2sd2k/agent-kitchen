// Draws the restaurant as one SVG string: a top-down pixel-art floor with a
// kitchen (subagents still cooking), a dining room (finished orders) and the
// head chef (the main session) on patrol. Pure: same input, same picture.
// This file draws what shows data; decor.ts draws the rest.

import type { Chef, Cook } from '../types'
import { cookLabel } from './shared'
import { backdrop, foreground } from './decor'
import {
  ago, at, bob, box, clip, DARK, DIM, diner, FOOD, H_MIN, HAIR, HOT, HUD, INK, label, cookInk, of, OK, BAD, pick, roomFor, SKIN,
  slide, sprite, steam, STEEL, step, STOVE, TABLE, WIDE, WOOD,
} from './pixels'
import type { Look, Room } from './pixels'

const CHEF = { fromPass: 30, y: 96, floorBelow: 172 }
const HUD_SHORT_BELOW = 600 // a room narrower than this gets the short chef line
const CHATTER = ['Yum!', 'So good', 'Thanks chef', '5 stars', 'Mmm', 'More pls']
const STATUS_INK: Record<Cook['status'], string> = { cooking: HOT, served: OK, burnt: BAD, stopped: DIM }

const hud = (room: Room, chef: Chef, counts: { cooking: number; served: number; failed: number }, hidden: number, title: string): string => {
  const w = room.w
  const doing = chef.tool ? `on ${clip(chef.tool, 24)}` : chef.isBusy ? 'thinking' : 'waiting for an order'
  const who = w < HUD_SHORT_BELOW ? 'CHEF' : 'HEAD CHEF (main session)'
  const failed = counts.failed > 0 ? ` · ${counts.failed} sent back` : ''
  const back = hidden > 0 ? ` (${hidden} in the back)` : ''
  return `${box(0, 0, w, HUD, '#3a2a3f')}${box(0, HUD - 4, w, 4, DARK)}
${label(12, 19, title, 12, HOT, 700, 'start')}${label(12, 34, `${counts.cooking} cooking${back}`, 10, INK, 400, 'start')}
${label(w - 12, 19, `${who}: ${doing}`, 12, INK, 700, 'end')}${label(w - 12, 34, `${counts.served} served${failed}`, 10, OK, 400, 'end')}`
}

const plate = (x: number, y: number, w: number, lines: readonly [string, string], ink: string): string =>
  `${box(x, y, w, 30, DARK, '', ' rx="3" opacity="0.86"')}${label(x + w / 2, y + 12, lines[0], 8.5, INK, 700)}${label(x + w / 2, y + 24, lines[1], 8, ink)}`

const stove = (now: number, room: Room, cook: Cook | undefined, index: number): string => {
  const cols = room.stoveXs.length
  const x = room.stoveXs[index % cols] ?? STOVE.left
  const y = room.stoveYs[Math.floor(index / cols)] ?? STOVE.top
  const unit = `${box(x + 16, y - 2, 76, 38, '#7d8496')}${box(x + 18, y, 72, 34, STEEL)}${box(x + 22, y + 4, 64, 22, '#5a6072')}${box(x + 62, y + 8, 18, 14, '#2f3340', '', ' rx="7"')}${box(x + 28, y + 28, 6, 3, DARK)}${box(x + 74, y + 28, 6, 3, DARK)}`
  if (!cook) {
    const pilot = box(x + 39, y + 14, 3, 3, '#6fa8ff', step('opacity', 1, 0.3, 1.2, at(now, 1.2, index * 0.2)))
    return `${unit}${pilot}${label(x + 54, y + 56, 'free stove', 8, '#8a7f6a')}`
  }
  const shirt = cookInk(cook)
  const fire = box(x + 28, y + 20, 22, 4, '#ff7b2e', step('height', 4, 7, 0.24, at(now, 0.24, index * 0.05)))
  const pot = `${fire}${box(x + 30, y + 6, 20, 14, '#eef0f6')}${box(x + 30, y + 6, 20, 3, '#c9cede')}${box(x + 38, y + 3, 4, 3, '#8d93a8')}${steam(now, x + 38, y - 2)}`
  const pan = `${box(x + 63, y + 9, 16, 12, '#3b4262', '', ' rx="6"')}${box(x + 68, y + 12, 2, 2, HOT, step('opacity', 1, 0, 0.3, at(now, 0.3, index * 0.1)))}${box(x + 73, y + 15, 2, 2, '#ffffff', step('opacity', 0, 1, 0.3, at(now, 0.3, index * 0.1)))}`
  const look: Look = { hair: of(HAIR, pick(cook.id, 1)), skin: of(SKIN, pick(cook.id, 2)), shirt, pants: '#3b4262', hat: 'cap', isBack: true }
  const second = `${cook.tool ? clip(cook.tool, 12) : 'starting'} · ${ago(now - cook.startedAt)}`
  return `${unit}${pot}${pan}<g>${bob(now, 0.6, index * 0.13)}${sprite(now, x + 36, y + 32, look, 'work', index)}</g>${plate(x + 2, y + 88, 104, [clip(cookLabel(cook), 19), second], shirt)}`
}

const dish = (now: number, x: number, y: number, cook: Cook): string => {
  if (cook.status === 'burnt') {
    return `${box(x, y, 24, 16, '#ffffff', '', ' rx="6"')}${box(x + 6, y + 4, 12, 8, '#1b1626', '', ' rx="3"')}${steam(now, x + 10, y - 2)}`
  }
  const food = cook.status === 'stopped' ? '#c9cede' : of(FOOD, pick(cook.id, 3))
  return `${box(x, y, 24, 16, '#ffffff', '', ' rx="6"')}${box(x + 5, y + 4, 14, 8, food, '', ' rx="3"')}${box(x + 9, y + 5, 4, 3, '#ffffff', '', ' opacity="0.5"')}`
}

const table = (now: number, room: Room, cook: Cook | undefined, index: number): string => {
  const cols = room.tableXs.length
  const x = room.tableXs[index % cols] ?? 0
  const y = room.tableYs[Math.floor(index / cols)] ?? TABLE.top
  const isServed = cook?.status === 'served'
  const seed = cook ? pick(cook.id, 4) : index
  const chairs = `${box(x - 8, y + 20, 16, 34, WOOD)}${box(x + TABLE.w - 8, y + 20, 16, 34, WOOD)}${box(x + 20, y - 4, 24, 14, WOOD)}${box(x + 60, y - 4, 24, 14, WOOD)}`
  const behind = isServed ? diner(now, x + 20, y - 16, seed + 2) + diner(now, x + 60, y - 16, seed + 3) : ''
  const cloth = `${box(x + 8, y + 8, TABLE.w - 16, 58, '#2f6f8a', '', ' rx="4"')}${box(x + 12, y + 12, TABLE.w - 24, 50, '#e9e2cf', '', ' rx="3"')}`
  if (!cook) {
    const candle = `${box(x + 50, y + 32, 4, 8, '#ffffff')}${box(x + 50, y + 27, 4, 5, HOT, step('height', 5, 3, 0.5, at(now, 0.5, index * 0.11)))}`
    const settings = `${box(x + 22, y + 30, 12, 12, '#ffffff', '', ' rx="6"')}${box(x + 70, y + 30, 12, 12, '#ffffff', '', ' rx="6"')}`
    return `${chairs}${cloth}${settings}${candle}`
  }
  const took = ago((cook.endedAt || now) - cook.startedAt)
  const word = isServed ? 'served' : cook.status === 'burnt' ? 'burnt' : 'stopped'
  const sides = isServed ? diner(now, x - 12, y + 16, seed) + diner(now, x + TABLE.w - 12, y + 16, seed + 1) : ''
  const drinks = isServed ? `${box(x + 22, y + 20, 6, 8, '#8fd3ff')}${box(x + 76, y + 46, 6, 8, '#f0a83a')}` : ''
  return `${chairs}${behind}${cloth}${dish(now, x + 40, y + 28, cook)}${drinks}${sides}${plate(x, y + 72, TABLE.w, [clip(cookLabel(cook), 19), `${word} · took ${took}`], STATUS_INK[cook.status])}`
}

/** A speech bubble that pops over a served table every few seconds. */
const chatter = (now: number, room: Room, cook: Cook | undefined, index: number): string => {
  if (cook?.status !== 'served') return ''
  const cols = room.tableXs.length
  const x = (room.tableXs[index % cols] ?? 0) + TABLE.w / 2
  const y = (room.tableYs[Math.floor(index / cols)] ?? TABLE.top) - 34
  const words = of(CHATTER, pick(cook.id, 6))
  const w = words.length * 6 + 14
  return `<g opacity="0"><animate attributeName="opacity" values="0;0;1;1;0" keyTimes="0;0.6;0.64;0.94;1" dur="11s" begin="${at(now, 11, index * 1.9)}" repeatCount="indefinite"/>${box(x - w / 2, y, w, 16, '#fff6e6', '', ' rx="4"')}${box(x - 3, y + 15, 6, 4, '#fff6e6')}${label(x, y + 11, words, 9, DARK, 700)}</g>`
}

/** The head chef walks the corridor between the pass and the tables, saying what is in hand. */
const headChef = (now: number, room: Room, chef: Chef): string => {
  const look: Look = { hair: '#8a8fa3', skin: '#f2c9a0', shirt: '#ffffff', pants: DARK, hat: 'toque' }
  const chefX = room.passX + CHEF.fromPass
  const cx = chefX + 18
  const words = chef.tool ? clip(chef.tool, 14) : chef.isBusy ? '...' : ''
  const w = words.length * 6 + 14
  const bubble = words
    ? `${box(cx - w / 2, CHEF.y - 36, w, 16, '#ffffff', '', ' rx="4"')}${box(cx - 3, CHEF.y - 21, 6, 4, '#ffffff')}<g>${label(cx, CHEF.y - 25, words, 9, DARK, 700)}${chef.tool ? '' : step('opacity', 1, 0.3, 0.6, at(now, 0.6))}</g>`
    : ''
  return `<g>${slide(now, 0, room.h - CHEF.floorBelow, chef.isBusy ? 12 : 22, 0)}${sprite(now, chefX, CHEF.y, look, 'walk', 9)}${box(chefX + 12, CHEF.y + 27, 12, 3, '#e2513a')}${bubble}</g>`
}

const DEFAULT_SEATS = 6
// The markup's own width: wider than any pane, so that a drawing given no
// width takes the whole slot.
const MARKUP_WIDTH = 2400

/** Cooks still cooking, oldest first, as many as there are stoves. */
export const atTheStoves = (cooks: readonly Cook[], stoves = DEFAULT_SEATS): Cook[] =>
  cooks.filter(c => c.status === 'cooking').slice(-stoves)

/** Finished orders, newest first, as many as there are tables. */
export const atTheTables = (cooks: readonly Cook[], tables = DEFAULT_SEATS): Cook[] =>
  cooks.filter(c => c.status !== 'cooking').sort((a, b) => b.endedAt - a.endedAt).slice(0, tables)

export const summary = (cooks: readonly Cook[]): { cooking: number; served: number; failed: number } => ({
  cooking: cooks.filter(c => c.status === 'cooking').length,
  served: cooks.filter(c => c.status === 'served').length,
  failed: cooks.filter(c => c.status === 'burnt' || c.status === 'stopped').length,
})

/** How many cooks and finished orders a room shows at once. */
export const seatsIn = (room: Room): { stoves: number; tables: number } => ({
  stoves: room.stoveXs.length * room.stoveYs.length,
  tables: room.tableXs.length * room.tableYs.length,
})

/**
 * The picture of a room. It keeps no proportions of its own: it fills the box
 * it is drawn in.
 */
export const kitchenSvg = (now: number, chef: Chef, cooks: readonly Cook[], room: Room = roomFor(WIDE, H_MIN), title = 'KITCHEN'): string => {
  const seats = seatsIn(room)
  const cooking = atTheStoves(cooks, seats.stoves)
  const done = atTheTables(cooks, seats.tables)
  const counts = summary(cooks)
  const stoves = Array.from({ length: seats.stoves }, (_, i) => stove(now, room, cooking[i], i))
  const tables = Array.from({ length: seats.tables }, (_, i) => table(now, room, done[i], i))
  const bubbles = Array.from({ length: seats.tables }, (_, i) => chatter(now, room, done[i], i))
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${room.w} ${room.h}" width="${MARKUP_WIDTH}" height="${Math.round((MARKUP_WIDTH * room.h) / room.w)}" preserveAspectRatio="none" shape-rendering="crispEdges">
${backdrop(now, room, cooking, counts.served, counts.failed)}${stoves.join('')}${tables.join('')}${foreground(now, room)}${headChef(now, room, chef)}${bubbles.join('')}${hud(room, chef, counts, counts.cooking - cooking.length, title)}</svg>`
}
