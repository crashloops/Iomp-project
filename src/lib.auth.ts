
export async function connectWallet(): Promise<string | null> {
  const eth = (window as any).ethereum
  if (!eth) return null
  const accounts = await eth.request({ method: 'eth_requestAccounts' })
  return accounts?.[0] || null
}
export async function getWallet(): Promise<string | null> {
  const eth = (window as any).ethereum
  if (!eth) return null
  const accounts = await eth.request({ method: 'eth_accounts' })
  return accounts?.[0] || null
}
