import { useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { emit } from '@tauri-apps/api/event'
import type { SessionEdit, SessionState } from '@core/lib/session'
import { subscribe } from './events'

export function useSession(): SessionState | null {
  const [session, setSession] = useState<SessionState | null>(null)
  useEffect(() => {
    const stop = subscribe<SessionState>('session', setSession)
    void invoke<SessionState | null>('session_state')
      .then((current) => current && setSession(current))
      .catch(() => {})
    return stop
  }, [])
  return session
}

// Every window hears the answer at once, without waiting for the next beat.
export const editSession = (edit: SessionEdit) =>
  void invoke<SessionState | null>('session_edit', { edit })
    .then((next) => next && emit('session', next))
    .catch(() => {})
