
import React from 'react'
import type { StoredEntry } from '../lib.db'

export function ShareModal({ entry, onClose }:{ entry: StoredEntry, onClose: ()=>void }){
  const url = makeShareUrl(entry)
  return (
    <div className="fixed inset-0 bg-black/60 grid place-items-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl p-4 w-full max-w-xl">
        <div className="text-lg font-semibold mb-2">Share link</div>
        <p className="text-sm text-slate-400 mb-3">Anyone with this link can decrypt the file. Use with care.</p>
        <textarea readOnly className="w-full h-28 bg-slate-950 border border-slate-700 rounded-xl p-2 text-slate-200">{url}</textarea>
        <div className="mt-3 flex gap-2 justify-end">
          <button className="rounded-xl bg-slate-800 px-3 py-1.5 text-sm hover:bg-slate-700" onClick={()=>navigator.clipboard.writeText(url)}>Copy</button>
          <button className="rounded-xl bg-indigo-500 px-3 py-1.5 text-sm hover:bg-indigo-400" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}

function makeShareUrl(e: StoredEntry){
  const u = new URL(location.href)
  u.hash = `id=${encodeURIComponent(e.id)}&k=${e.keyB64}&iv=${e.ivB64}`
  return u.toString()
}
