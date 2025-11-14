
// Simple deterministic ID: sha-256 over bytes, then prefix with 'bafy' to resemble a CID.
export async function fakeCidFromBlob(blob: Blob) {
  const buf = await blob.arrayBuffer()
  const hash = await crypto.subtle.digest('SHA-256', buf)
  const hex = [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2,'0')).join('')
  // shorten for UI but keep stable
  return 'bafy' + hex.slice(0, 46)
}
