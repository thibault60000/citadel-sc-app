import { useRef } from 'react'

const MAX_STEPS = 60

export function useHistory<T>(current: T, onChange: (next: T) => void) {
  const past = useRef<T[]>([])
  const future = useRef<T[]>([])

  const save = (next: T, step = true) => {
    if (step) {
      past.current = [...past.current.slice(1 - MAX_STEPS), current]
      future.current = []
    }
    onChange(next)
  }
  const move = (from: T[], to: T[]) => {
    const next = from.pop()
    if (next === undefined) return
    to.push(current)
    onChange(next)
  }

  return {
    save,
    undo: () => move(past.current, future.current),
    redo: () => move(future.current, past.current),
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
  }
}
