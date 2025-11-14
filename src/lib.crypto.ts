
export async function encryptFile(file: File) {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt','decrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const buf = await file.arrayBuffer()
  const ct = await crypto.subtle.encrypt({ name:'AES-GCM', iv }, key, buf)
  const rawKey = await crypto.subtle.exportKey('raw', key)
  return {
    encryptedBlob: new Blob([ct], { type: file.type || 'application/octet-stream' }),
    rawKey,
    iv
  }
}

export async function decryptToBlob(cipherBlob: Blob, rawKey: ArrayBuffer, iv: Uint8Array, mime: string) {
  const key = await crypto.subtle.importKey('raw', rawKey, { name:'AES-GCM' }, false, ['decrypt'])
  const ct = await cipherBlob.arrayBuffer()
  const pt = await crypto.subtle.decrypt({ name:'AES-GCM', iv }, key, ct)
  return new Blob([pt], { type: mime || 'application/octet-stream' })
}

export function bufToB64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf)
  let bin=''
  for (let i=0;i<bytes.length;i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin)
}
export function b64ToBuf(b64: string) {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i)
  return bytes.buffer
}
