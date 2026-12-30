const DB = 'citadelle-holo'
const STORE = 'models'
const KEEP = 12

interface Entry {
  key: string
  bytes: ArrayBuffer
  at: number
}

let db: Promise<IDBDatabase> | null = null
function open(): Promise<IDBDatabase> {
  db ??= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'key' })
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
  db.catch(() => (db = null))
  return db
}

const done = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })

export async function cachedModel(key: string): Promise<ArrayBuffer | null> {
  try {
    const store = (await open()).transaction(STORE, 'readwrite').objectStore(STORE)
    const e = await done(store.get(key) as IDBRequest<Entry | undefined>)
    if (!e) return null
    store.put({ ...e, at: Date.now() })
    return e.bytes
  } catch {
    return null
  }
}

export async function keepModel(key: string, bytes: ArrayBuffer): Promise<void> {
  try {
    const store = (await open()).transaction(STORE, 'readwrite').objectStore(STORE)
    await done(store.put({ key, bytes, at: Date.now() } satisfies Entry))
    const all = await done(store.getAll() as IDBRequest<Entry[]>)
    for (const e of all.sort((a, b) => b.at - a.at).slice(KEEP)) store.delete(e.key)
  } catch {
    // Storage full or unavailable: the model is downloaded again next time.
  }
}
