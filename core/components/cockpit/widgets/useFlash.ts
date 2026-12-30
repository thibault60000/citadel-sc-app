import { useState } from 'react'

// A value that clears itself after a delay.
export function useFlash<T = string>(ms: number): [T | null, (value: T) => void] {
  const [value, setValue] = useState<T | null>(null)
  const flash = (next: T) => {
    setValue(next)
    setTimeout(() => setValue(null), ms)
  }
  return [value, flash]
}
