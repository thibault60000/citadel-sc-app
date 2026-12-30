import { useLayoutEffect, useState, type RefObject } from 'react'

export interface Point {
  x: number
  y: number
}

export interface Box extends Point {
  w: number
  h: number
}

// Pixels kept between the panels and the edges of the window.
export const GAP = 10

export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

export const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

export function readPoint(store: string): Point | null {
  try {
    const p = JSON.parse(localStorage.getItem(store) ?? 'null') as Point | null
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : null
  } catch {
    return null
  }
}

export function useMeasured(ref: RefObject<HTMLElement | null>, side: 'offsetWidth' | 'offsetHeight', initial: number): number {
  const [value, setValue] = useState(initial)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- Any render can resize the element, and an unchanged size sets nothing.
  useLayoutEffect(() => {
    const size = ref.current?.[side]
    if (size && size !== value) setValue(size)
  })
  return value
}
