
import { set, get, del, update, keys } from 'idb-keyval'

export type StoredEntry = {
  id: string
  name: string
  size: number
  mime: string
  createdAt: number
  ivB64: string
  keyB64: string
  // encrypted blob stored separately under key 'blob:<id>'
}

export async function putEntry(e: StoredEntry) {
  await set('entry:'+e.id, e)
}
export async function getEntry(id: string) {
  return get<StoredEntry>('entry:'+id)
}
export async function removeEntry(id: string) {
  await del('entry:'+id)
  await del('blob:'+id)
}
export async function putBlob(id: string, blob: Blob) {
  await set('blob:'+id, blob)
}
export async function getBlob(id: string) {
  return get<Blob>('blob:'+id)
}
export async function listEntries(): Promise<StoredEntry[]> {
  const ks = await keys()
  const out: StoredEntry[] = []
  for (const k of ks) {
    if (typeof k === 'string' && k.startsWith('entry:')) {
      const e = await get<StoredEntry>(k)
      if (e) out.push(e)
    }
  }
  // newest first
  out.sort((a,b)=> b.createdAt - a.createdAt)
  return out
}
