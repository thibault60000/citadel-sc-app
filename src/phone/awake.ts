// The Wake Lock API needs HTTPS, which the PC's local server does not have: nosleep.js plays a silent video instead.
// Either one only starts from a user gesture.
import { useEffect } from 'react'
import type NoSleep from 'nosleep.js'

let lock: Promise<NoSleep> | null = null
const load = () => (lock ??= import('nosleep.js').then((m) => new m.default()))

export function useAwake(on: boolean) {
  useEffect(() => {
    if (!on) return
    let gone = false
    let held = false
    void load()
    const start = () => {
      if (held || gone) return
      void load()
        .then((l) => l.enable())
        .then(() => (held = true))
        .catch(() => {})
    }
    // The phone drops the lock when the page is hidden.
    const back = () => (held = false)
    window.addEventListener('pointerup', start)
    document.addEventListener('visibilitychange', back)
    return () => {
      gone = true
      window.removeEventListener('pointerup', start)
      document.removeEventListener('visibilitychange', back)
      void load().then((l) => l.disable())
    }
  }, [on])
}
