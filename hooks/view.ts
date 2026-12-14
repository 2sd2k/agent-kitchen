import type { Chef, Cook } from '../types'
import { H_MIN, MIDDLE, NARROW, roomFor, WIDE, widthOf } from './pixels'
import type { Room } from './pixels'
import { kitchenSvg } from './scene'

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
 * The room and the picture's box for a pixel viewport. Choose the
 * widest layout the pane shows near life size, as tall as the pane's own
 * proportions make it, drawn the slot's whole width (no `width`: the element
 * takes the slot). A pane wider than the shortest room gets that room, as
 * wide as its height allows.
 */
const fitTo = (width: number, height: number): Fit => {
  const paneWidth = Math.max(1, width)
  const paneHeight = Math.max(1, height)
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

export const drawKitchen = (now: number, chef: Chef, cooks: readonly Cook[], width: number, height: number, title?: string) => {
  const fit = fitTo(width, height)
  const whole = kitchenSvg(now, chef, cooks, fit.room, title)
  const isOver = whole.length > PICTURE_BUDGET
  const picture = isOver ? kitchenSvg(now, chef, cooks, fit.short, title) : whole
  const renderedHeight = isOver && fit.width === undefined ? drawnHeight(fit.short, fit.paneWidth) : fit.height
  return { picture, size: fit.width === undefined ? { height: renderedHeight } : { height: renderedHeight, width: fit.width } }
}
