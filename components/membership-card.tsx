"use client"

import { useId, useState } from "react"
import { createPortal } from "react-dom"
import { Bike, Loader2, Printer, Wallet } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { createMembershipCard } from "@/app/actions/wallet"

export function MembershipCard({ email, name, expires, membershipType, since }: { email: string; name?: string; expires?: string; membershipType?: string | null; since?: string | null }) {
  const codeId = useId()
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [url, setUrl] = useState<string | null>(null)

  async function prepare() {
    setBusy(true)
    setError(null)
    try {
      const response = await createMembershipCard(email, code)
      if ("error" in response) setError(response.error)
      else { setUrl(response.url); setCode("") }
    } catch {
      setError("We couldn't connect. Please try again shortly.")
    } finally { setBusy(false) }
  }

  return (
    <section className="mt-5 space-y-3 border-t border-bike-green/30 pt-4" aria-label="Membership card preview">
      <h4 className="font-subheading font-semibold text-bike-green-dark">Take your membership with you</h4>
      <p className="text-sm text-bike-green-dark">Try your card in Apple Wallet or Google Wallet, or print a copy.</p>
      {url ? (
        <div role="status" className="space-y-2">
          <p className="text-sm">Your card is ready. Open it to save it to your wallet.</p>
          <Button asChild className="bg-bike-blue text-white hover:bg-bike-blue-dark">
            <a href={url} target="_blank" rel="noopener noreferrer"><Wallet aria-hidden="true" />Add to Wallet<span className="sr-only"> (opens in a new tab)</span></a>
          </Button>
        </div>
      ) : (
        <form onSubmit={event => { event.preventDefault(); void prepare() }} className="space-y-2">
          <label htmlFor={codeId} className="block text-sm font-medium">Preview code</label>
          <p id={`${codeId}-hint`} className="text-xs">Use the code from the organizer to try the wallet preview.</p>
          <Input id={codeId} type="password" autoComplete="off" required maxLength={256} value={code}
            onChange={event => setCode(event.target.value)} aria-describedby={`${codeId}-hint`} disabled={busy} />
          <Button type="submit" disabled={busy || !code.trim()} className="bg-bike-blue text-white hover:bg-bike-blue-dark">
            {busy ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Wallet aria-hidden="true" />}
            {busy ? "Preparing your card…" : "Prepare wallet card"}
          </Button>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      <Button type="button" variant="outline" onClick={() => window.print()}><Printer aria-hidden="true" />Print / Save as PDF</Button>
      {typeof document !== "undefined" && createPortal(
        <div className="membership-print-sheet">
          <div className="membership-print-card">
            <h1><Bike aria-hidden="true" width={24} height={24} />Bike Easy</h1>
            <p>Membership card</p>
            <h2>{name || "Bike Easy member"}</h2>
            {membershipType && <p>{membershipType}</p>}
            {since && !Number.isNaN(Date.parse(since)) && <p>Member since {new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(since))}</p>}
            {expires && <p>Valid through {expires.slice(0, 10)}</p>}
            <p>Making bicycling easy, safe, and fun.</p>
            <small>Membership checked {new Date().toLocaleDateString("en-US")}. Questions? info@bikeeasy.org</small>
          </div>
        </div>, document.body)}
    </section>
  )
}
