// Run inside the application container via a Coolify scheduled task.
const secret = process.env.WALLET_SYNC_SECRET
if (!secret) throw new Error("WALLET_SYNC_SECRET is not configured")
const response = await fetch("http://127.0.0.1:3000/api/wallet/sync", {
  method: "POST",
  headers: { Authorization: `Bearer ${secret}` },
  signal: AbortSignal.timeout(3300000),
})
if (!response.ok) throw new Error(`Wallet sync returned HTTP ${response.status}`)
const result = await response.json()
console.log(JSON.stringify(result))
if (result.failed > 0) process.exitCode = 1
