import { listen } from '@tauri-apps/api/event'

// Returns the cleanup, ready to be returned from an effect.
export function subscribe<T>(event: string, handle: (payload: T) => void): () => void {
  const stop = listen<T>(event, (e) => handle(e.payload))
  return () => void stop.then((off) => off())
}
