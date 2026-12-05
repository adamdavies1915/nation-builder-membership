import { createHash, timingSafeEqual } from "node:crypto"
import { WalletStore } from "./wallet-store"

export function walletPreviewEnabled(email: string): boolean {
  const allowed = (process.env.WALLET_TEST_EMAILS || "").split(",").map(value => value.trim().toLowerCase())
  return Boolean(process.env.WALLETWALLET_API_KEY && (process.env.WALLET_PREVIEW_CODE?.length || 0) >= 16 && allowed.includes(email.trim().toLowerCase()))
}

export function validPreviewCode(code: string): boolean {
  const expected = process.env.WALLET_PREVIEW_CODE
  if (!expected || expected.length < 16 || code.length > 256) return false
  const hash = (value: string) => createHash("sha256").update(value).digest()
  return timingSafeEqual(hash(code), hash(expected))
}

export interface WalletMember {
  name?: string
  membershipExpires?: string | null
  membershipType?: string | null
  membershipStarted?: string | null
}

export function passBody(member: WalletMember) {
  // NationBuilder date-only values are valid through the end of that date in New Orleans.
  let expirationDate: string | undefined
  if (member.membershipExpires) {
    const value = member.membershipExpires
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const day = new Date(`${value}T12:00:00Z`)
      if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== value) throw new Error("Invalid membership expiration")
      const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", timeZoneName: "shortOffset" }).formatToParts(day)
      const offset = parts.find(part => part.type === "timeZoneName")?.value === "GMT-5" ? "-05:00" : "-06:00"
      expirationDate = new Date(`${value}T23:59:59${offset}`).toISOString()
    } else {
      if (!/(Z|[+-]\d{2}:\d{2})$/.test(value)) throw new Error("Membership expiration needs a timezone")
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) throw new Error("Invalid membership expiration")
      expirationDate = date.toISOString()
    }
    if (Date.parse(expirationDate) <= Date.now()) throw new Error("Membership has expired")
  }
  return {
    logoText: "Bike Easy",
    organizationName: "Bike Easy",
    description: "Bike Easy membership card",
    colorPreset: "blue",
    primaryFields: [{ label: "MEMBER", value: member.name?.trim() || "Bike Easy member" }],
    secondaryFields: [
      { label: "MEMBERSHIP", value: member.membershipType || "Active membership" },
      ...(member.membershipStarted && !Number.isNaN(Date.parse(member.membershipStarted))
        ? [{ label: "MEMBER SINCE", value: new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(member.membershipStarted)) }]
        : []),
    ],
    ...(expirationDate ? { expirationDate, headerFields: [{ label: "EXPIRES", value: member.membershipExpires!.slice(0, 10) }] } : {}),
    backFields: [{ label: "Membership", value: "Thank you for supporting Bike Easy. Questions? info@bikeeasy.org" }],
    sharingProhibited: true,
  }
}

export type PassRecord = { state: "ready"; serial: string; url: string; bodyHash: string; email: string } | { state: "pending" }

export async function getWalletPass(email: string, code: string, lookup: () => Promise<any>) {
  const unavailable = { error: "Wallet preview is not available for these details. Check your preview code or contact the organizer." }
  if (!walletPreviewEnabled(email)) return unavailable
  const store = new WalletStore()
  const id = createHash("sha256").update(email.trim().toLowerCase()).digest("hex")
  // Bound code guesses and repeated upstream requests for each allowed test member.
  const attemptKey = `wallet:attempts:${id}:${Math.floor(Date.now() / 600000)}`
  const attempts = await store.incr(attemptKey)
  if (attempts === 1) await store.expire(attemptKey, 660)
  if (attempts > 10) return { error: "Too many attempts. Please try again in ten minutes." }
  if (!validPreviewCode(code)) return unavailable
  const member = await lookup()
  if (member.error || !member.found || !member.isMember) return { error: "We couldn't confirm an active membership. Check your membership again." }
  let body: ReturnType<typeof passBody>
  try { body = passBody(member) } catch { return { error: "Your membership expiration needs checking. Please contact info@bikeeasy.org." } }
  const bodyHash = createHash("sha256").update(JSON.stringify(body)).digest("hex")
  const key = `wallet:pass:${id}`
  const record = await store.get<PassRecord>(key)
  if (record?.state === "pending") return { error: "Your card is being prepared or needs review. Please contact the organizer before trying again." }
  if (record?.state === "ready" && record.bodyHash === bodyHash) return { url: record.url }
  if (!record) {
    // A durable reservation prevents duplicate charges after double clicks, timeouts, or server restarts.
    const reserved = await store.set(key, { state: "pending" }, { nx: true })
    if (!reserved) return { error: "Your card is being prepared. Please try again shortly." }
  }
  const response = await fetch(record?.state === "ready"
    ? `https://api.walletwallet.dev/api/passes/${encodeURIComponent(record.serial)}`
    : "https://api.walletwallet.dev/api/passes", {
    method: record ? "PUT" : "POST",
    headers: { Authorization: `Bearer ${process.env.WALLETWALLET_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) {
    // Only definitive rejections release a creation reservation; 5xx/timeouts may have issued a pass.
    if (!record && [400, 401, 403, 429].includes(response.status)) await store.del(key)
    return { error: response.status === 429 ? "Wallet service limit reached. Please contact the organizer." : "We couldn't prepare your wallet card. Please contact the organizer." }
  }
  const data = await response.json()
  const url = record?.state === "ready" ? record.url : data.shareUrl
  const serial = record?.state === "ready" ? record.serial : data.serialNumber
  if (typeof serial !== "string" || !serial || typeof url !== "string") throw new Error("Invalid wallet response")
  const parsed = new URL(url)
  if (parsed.protocol !== "https:" || !["pass.walletwallet.dev", "www.walletwallet.dev", "walletwallet.dev"].includes(parsed.hostname) || !parsed.pathname.startsWith("/p/") || parsed.username || parsed.password) throw new Error("Invalid wallet link")
  await store.set(key, { state: "ready", serial, url, bodyHash, email: email.trim().toLowerCase() })
  return { url }
}
