// Every frame goes through ArrivalWatch: the widgets' four redraws a second would miss the end of a jump.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ArrivalShow } from '@core/components/cockpit/Arrival'
import { arrivalCard, arrivalSample, ArrivalWatch, type Arrival, type ArrivalCue, type ArrivalPrefs } from '@core/lib/arrival'
import type { DesktopPlace } from '@core/lib/pack'
import { emptyState, merge, type Stamped } from '@core/lib/telemetry'
import { subscribe } from '../events'

export const ARRIVAL_TRY = 'arrival-try'
const TRY_APPROACH_MS = 800

const SAMPLE: DesktopPlace = {
  slug: 'everus-harbor',
  name: 'Everus Harbor',
  system: 'Stanton',
  kind: 'station',
  parent: 'Hurston',
  services: { hab: 1, clinic: 1, refuel: 1, repair: 1, shops: 1, food: 1, trade: 1, freight: 1, cargo: 1 },
  armistice: true,
}
export const sampleArrival = (places: DesktopPlace[] | undefined): Arrival => {
  const known = places?.find((p) => p.slug === SAMPLE.slug && p.services)
  return { loc: { id: SAMPLE.slug, name: SAMPLE.name }, above: [], place: known ?? SAMPLE }
}

const NONE: DesktopPlace[] = []

export function useArrival(on: boolean, prefs: ArrivalPrefs, places: DesktopPlace[] = NONE) {
  const [show, setShow] = useState<ArrivalShow | null>(null)
  const watch = useRef<ArrivalWatch | null>(null)
  const id = useRef(0)
  const now = useRef({ places, approach: prefs.entry === 'approach' })
  now.current = { places, approach: prefs.entry === 'approach' }

  useEffect(() => {
    if (!on) {
      setShow(null)
      return
    }
    const arrivals = new ArrivalWatch(now.current.places)
    watch.current = arrivals
    let state = emptyState()
    let since = Date.now()
    const apply = (cue: ArrivalCue) => {
      if (cue.type === 'cancel') return setShow((x) => (x && !x.landed ? null : x))
      const card = arrivalCard(cue.arrival)
      if (cue.type === 'approach') return setShow({ id: ++id.current, card, approach: cue.ms, landed: false })
      // A growing title lands in place, anything else starts a new one.
      setShow((x) => (x && !x.landed ? { ...x, card, landed: true } : { id: ++id.current, card, approach: null, landed: true }))
    }
    const stop = subscribe<Stamped[]>('telemetry-frames', (batch) => {
      arrivals.places = now.current.places
      arrivals.approach = now.current.approach
      for (const frame of batch) {
        state = merge(state, [frame])
        const cue = arrivals.step(arrivalSample(state, since), frame.at)
        since = frame.at
        if (cue) apply(cue)
      }
    })
    return () => {
      watch.current = null
      stop()
    }
  }, [on])

  // Preview from the settings: the current location, or the sample station.
  useEffect(() => {
    let land: ReturnType<typeof setTimeout> | undefined
    const stop = subscribe(ARRIVAL_TRY, () => {
      clearTimeout(land)
      const card = arrivalCard(watch.current?.current() ?? sampleArrival(now.current.places))
      const mine = ++id.current
      const grow = now.current.approach
      setShow({ id: mine, card, approach: grow ? TRY_APPROACH_MS : null, landed: !grow })
      if (grow) land = setTimeout(() => setShow((x) => (x?.id === mine ? { ...x, landed: true } : x)), TRY_APPROACH_MS)
    })
    return () => {
      clearTimeout(land)
      stop()
    }
  }, [])

  const done = useCallback(() => setShow(null), [])
  return [show, done] as const
}
