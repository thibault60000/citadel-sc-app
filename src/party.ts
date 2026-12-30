import { useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import type { Party } from '@core/lib/party'
import { subscribe } from './events'

export function useParty(): Party | null {
  const [party, setParty] = useState<Party | null>(null)
  useEffect(() => {
    const stop = subscribe<Party>('party', setParty)
    void invoke<Party | null>('party_state')
      .then((current) => current && setParty(current))
      .catch(() => {})
    return stop
  }, [])
  return party
}
