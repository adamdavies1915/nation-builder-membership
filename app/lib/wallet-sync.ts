import { createHash } from "node:crypto"
import { WalletStore } from "./wallet-store"
import { passBody, type PassRecord, type WalletMember } from "./wallet"

type Membership = WalletMember & { error?: string; found?: boolean; isMember?: boolean }

export async function syncWallets(lookup: (email: string) => Promise<Membership>) {
  const store = new WalletStore()
  const summary = { checked: 0, updated: 0, unchanged: 0, failed: 0 }
  // One job at a time across web/cron processes, with recovery after a crashed job.
  if (!store.set("wallet:sync-lock", true, { nx: true })) return { ...summary, busy: true }
  store.expire("wallet:sync-lock", 3600)
  try {
    for (const { key, value: record } of store.passes<PassRecord>()) {
      if (record.state !== "ready" || !record.email) continue
      summary.checked++
      try {
        const member = await lookup(record.email)
        if (member.error || typeof member.found !== "boolean") { summary.failed++; continue }
        let inactive = !member.found || !member.isMember
        let activeBody: ReturnType<typeof passBody> | undefined
        if (!inactive) {
          try { activeBody = passBody(member) }
          catch (error) {
            if (error instanceof Error && error.message === "Membership has expired") inactive = true
            else throw error
          }
        }
        const body = inactive ? {
          ...passBody({ ...member, membershipExpires: null }),
          secondaryFields: [{ label: "STATUS", value: "Membership inactive" }],
          // Fixed past date keeps repeated syncs idempotent. Renewals restore the same pass.
          expirationDate: "2000-01-01T00:00:00Z",
          headerFields: [{ label: "STATUS", value: "Inactive" }],
        } : activeBody!
        const bodyHash = createHash("sha256").update(JSON.stringify(body)).digest("hex")
        if (bodyHash === record.bodyHash) { summary.unchanged++; continue }
        const response = await fetch(`https://api.walletwallet.dev/api/passes/${encodeURIComponent(record.serial)}`, {
          method: "PUT", headers: { Authorization: `Bearer ${process.env.WALLETWALLET_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(15000),
        })
        if (!response.ok) { summary.failed++; continue }
        store.set(key, { ...record, bodyHash })
        summary.updated++
      } catch { summary.failed++ }
    }
    return summary
  } finally { store.del("wallet:sync-lock") }
}
