import React, { useEffect, useMemo, useState, useCallback } from 'react'
import { Header } from './components/Header'
import { Sidebar } from './components/Sidebar'
import { UploadArea } from './components/UploadArea'
import { FileList } from './components/FileList'
import { DetailsPane } from './components/DetailsPane'
import { Toast } from './components/Toast'
import { connectWallet, getWallet } from './lib.auth'
import { encryptFile, bufToB64, b64ToBuf, decryptToBlob } from './lib.crypto'
import { MockStorage, type StorageAdapter } from './adapters.storage'
import type { StoredEntry } from './lib.db'
import { PreviewModal } from './components/PreviewModal'

type Tab = 'drive' | 'shared' | 'starred' | 'trash'

type ToastType = 'info' | 'success' | 'error'
type ToastState = { id: number; message: string; type: ToastType }

export default function App({ initialTab }: { initialTab?: 'shared' } = {}) {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof globalThis.window !== 'undefined') {
      try {
        const stored = globalThis.localStorage.getItem('ddrive.theme')
        if (stored === 'dark' || stored === 'light') return stored
      } catch {}
    }
    return 'dark'
  })

  const [address, setAddress] = useState<string | null>(null)
  const [storage] = useState<StorageAdapter>(MockStorage)
  const [entries, setEntries] = useState<StoredEntry[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [uploading, setUploading] = useState<{ name: string; pct: number }[]>([])
  const [preview, setPreview] = useState<{ url: string; mime: string; name: string } | null>(
    null
  )
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list')

  const [tab, setTab] = useState<Tab>(initialTab === 'shared' ? 'shared' : 'drive')
  const [trashedIds, setTrashedIds] = useState<string[]>([])
  const [starredIds, setStarredIds] = useState<string[]>([])
  const [showDetails, setShowDetails] = useState(true)

  const [toast, setToast] = useState<ToastState | null>(null)
  const selectionCount = selectedIds.length

// if you want: only treat as "selected entry" when exactly one is picked
const selectedEntry =
  selectionCount === 1
    ? entries.find(e => e.id === selectedIds[0]) ?? null
    : null

  useEffect(() => {
    try {
      globalThis.localStorage.setItem('ddrive.theme', theme)
    } catch {}
  }, [theme])

  const closePreview = useCallback(() => {
    setPreview(prev => {
      try {
        if (prev?.url) URL.revokeObjectURL(prev.url)
      } catch {}
      return null
    })
  }, [])

  function showToast(message: string, type: ToastType = 'info') {
    const id = Date.now()
    setToast({ id, message, type })
    globalThis.setTimeout(() => {
      setToast(current => (current?.id === id ? null : current))
    }, 2500)
  }

  const driveEntries = useMemo(
    () => entries.filter(e => !trashedIds.includes(e.id)),
    [entries, trashedIds]
  )
  const trashEntries = useMemo(
    () => entries.filter(e => trashedIds.includes(e.id)),
    [entries, trashedIds]
  )
  const starredEntries = useMemo(
    () => entries.filter(e => starredIds.includes(e.id) && !trashedIds.includes(e.id)),
    [entries, starredIds, trashedIds]
  )

  const visibleEntries = useMemo(() => {
    if (tab === 'trash') return trashEntries
    if (tab === 'starred') return starredEntries
    return driveEntries
  }, [tab, driveEntries, trashEntries, starredEntries])

  const isTrashView = tab === 'trash'

  const storageUsedBytes = useMemo(
    () => driveEntries.reduce((sum, e) => sum + (e.size || 0), 0),
    [driveEntries]
  )

  const selected = useMemo(
    () => entries.find(e => e.id === selectedId) || null,
    [entries, selectedId]
  )

  useEffect(() => {
    getWallet().then(setAddress)
    refreshList()

    try {
      const rawTrash = localStorage.getItem('ddrive.trashedIds')
      if (rawTrash) setTrashedIds(JSON.parse(rawTrash))
    } catch {}

    try {
      const rawStar = localStorage.getItem('ddrive.starredIds')
      if (rawStar) setStarredIds(JSON.parse(rawStar))
    } catch {}

    const h = new URL(location.href).hash.slice(1)
    const params = new URLSearchParams(h)
    const id = params.get('id')
    const k = params.get('k')
    const iv = params.get('iv')
    if (id && k && iv) {
      setSelectedId(id)
      setSelectedIds([id])
    }
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem('ddrive.trashedIds', JSON.stringify(trashedIds))
    } catch {}
  }, [trashedIds])

  useEffect(() => {
    try {
      localStorage.setItem('ddrive.starredIds', JSON.stringify(starredIds))
    } catch {}
  }, [starredIds])

  async function refreshList() {
    const list = await storage.list()
    setEntries(list)
  }

  async function onFiles(files: FileList) {
    const batch = Array.from(files)
    for (const f of batch) {
      setUploading(u => [...u, { name: f.name, pct: 0 }])
      const onProgress = (pct: number) =>
        setUploading(u => u.map(r => (r.name === f.name ? { ...r, pct } : r)))
      try {
        const { encryptedBlob, rawKey, iv } = await encryptFile(f)
        const id = await storage.upload(
          encryptedBlob,
          {
            name: f.name,
            size: f.size,
            mime: f.type || 'application/octet-stream',
            ivB64: bufToB64(iv.buffer),
            keyB64: bufToB64(rawKey),
          },
          onProgress
        )
        await refreshList()
        setSelectedId(id)
        setSelectedIds([id])
        showToast('Upload complete', 'success')
      } catch (e) {
        alert('Upload failed: ' + (e as any).message)
        showToast('Upload failed', 'error')
      } finally {
        setUploading(u => u.filter(x => x.name !== f.name))
      }
    }
  }

  async function openFile(id: string) {
    try {
      const { blob, entry } = await storage.downloadEncrypted(id)
      const rawKey = b64ToBuf(entry.keyB64)
      const iv = new Uint8Array(b64ToBuf(entry.ivB64))
      const mime = entry.mime || 'application/octet-stream'

      const plain = await decryptToBlob(blob, rawKey, iv, mime)
      const url = URL.createObjectURL(plain)

      // In-app preview
      setPreview(prev => {
        try {
          if (prev?.url) URL.revokeObjectURL(prev.url)
        } catch {}
        return { url, mime, name: entry.name }
      })
    } catch (e) {
      alert('Open failed: ' + (e as any).message)
      showToast('Open failed', 'error')
    }
  }

  function moveToTrash(id: string) {
    setTrashedIds(prev => (prev.includes(id) ? prev : [...prev, id]))
    setSelectedIds(prev => prev.filter(x => x !== id))
    if (selectedId === id) setSelectedId(null)
    showToast('Moved to Trash', 'info')
  }

  async function remove(id: string) {
    await storage.remove(id)
    await refreshList()
    setTrashedIds(prev => prev.filter(x => x !== id))
    setSelectedIds(prev => prev.filter(x => x !== id))
    if (selectedId === id) setSelectedId(null)
    showToast('File deleted permanently', 'success')
  }

  function copyShare(e: StoredEntry) {
    const u = new URL(location.href)
    u.hash = `id=${encodeURIComponent(e.id)}&k=${e.keyB64}&iv=${e.ivB64}`
    navigator.clipboard.writeText(u.toString())
    showToast('Link copied to clipboard', 'success')
  }

  function renameEntry(id: string, name: string) {
    setEntries(prev => prev.map(e => (e.id === id ? { ...e, name } : e)))
    if (selectedId === id) setSelectedId(id)
    showToast(`Renamed to "${name}"`, 'info')
  }

  function setSelection(ids: string[]) {
    setSelectedIds(ids)
    setSelectedId(ids.length ? ids[ids.length - 1] : null)
  }

  function toggleStar(id: string) {
    setStarredIds(prev => {
      const exists = prev.includes(id)
      const next = exists ? prev.filter(x => x !== id) : [...prev, id]
      showToast(exists ? 'Removed from Starred' : 'Added to Starred', 'info')
      return next
    })
  }

  async function connect() {
    const addr = await connectWallet()
    if (!addr) alert('MetaMask not detected. Please install or enable it.')
    setAddress(addr)
  }

  function toggleTheme() {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'))
  }

  const rootClasses =
    theme === 'dark'
      ? 'bg-slate-950 text-slate-100'
      : 'bg-slate-50 text-slate-900'

  return (
    <div className={`min-h-screen flex flex-col ${rootClasses}`}>
      <Header
        address={address}
        onConnect={connect}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <main className="flex flex-1 overflow-hidden">
        <Sidebar
          activeTab={tab}
          onChangeTab={setTab}
          storageUsedBytes={storageUsedBytes}
          storageLimitBytes={5 * 1024 ** 3}
          theme={theme}
        />

        <section className="flex-1 p-4 space-y-4 flex flex-col overflow-hidden">
          <UploadArea onFiles={onFiles} theme={theme} />


          {uploading.length > 0 && (
            <div className="mb-3 space-y-2">
              {uploading.map(u => (
                <div
                  key={u.name}
                  className="bg-slate-900/60 rounded-xl p-2 border border-slate-800"
                >
                  <div className="flex items-center justify-between text-sm">
                    <span>{u.name}</span>
                    <span>{u.pct.toFixed(0)}%</span>
                  </div>
                  <div className="h-1.5 bg-slate-800 rounded-full mt-2 overflow-hidden">
                    <div
                      className="h-full bg-indigo-500"
                      style={{ width: `${u.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
          {/* Search stub */}
          <div className="mt-1">
            <div
              className={
                'rounded-xl px-4 py-2 text-sm ' +
                (theme === 'dark'
                  ? 'bg-slate-900 text-slate-100'
                  : 'bg-white border border-slate-200 text-slate-500 shadow-sm')
              }
            >
              Search by name or tag... (coming soon)
            </div>
          </div>

          <FileList
            entries={visibleEntries}
            selectedId={selectedId}
            selectedIds={selectedIds}
            viewMode={viewMode}
            onChangeView={setViewMode}
            onSetSelection={setSelection}
            onOpen={openFile}
            onRemove={id => (isTrashView ? remove(id) : moveToTrash(id))}
            isTrashView={isTrashView}
            showDetails={showDetails}
            onToggleDetails={() => setShowDetails(v => !v)}
            onRename={renameEntry}
            starredIds={starredIds}
            onToggleStar={toggleStar}
            theme={theme}          
          />

        </section>

        {showDetails && (
          <aside
            className={
              'w-full max-w-md border-l p-4 ' +
              (theme === 'dark' ? 'border-slate-800' : 'border-slate-200')
            }
          >
            <DetailsPane
  entry={selectedEntry} selectionCount={selectionCount}
  onCopyLink={copyShare}
  onRename={renameEntry}
  theme={theme}
/>

          </aside>
        )}
      </main>

      {preview && (
        <PreviewModal
          url={preview.url}
          mime={preview.mime}
          name={preview.name}
          onClose={closePreview}
        />
      )}

      {toast && <Toast message={toast.message} type={toast.type} />}

      <footer
        className={
          'border-t px-4 py-3 text-xs ' +
          (theme === 'dark' ? 'border-slate-800 text-slate-500' : 'border-slate-200 text-slate-500')
        }
      >
        Drive-like UX • Client-side encryption • Mock storage (IndexedDB). Adapters ready for
        IPFS/Smart Contract later.
      </footer>
    </div>
  )
}
