"use client"

import { useState } from "react"
import { createPortal } from "react-dom"
import { Loader2, Printer, Wallet } from "lucide-react"
import { Button } from "@/components/ui/button"
import { createMembershipCard } from "@/app/actions/wallet"

type CardProps = { email: string; name?: string; expires?: string; membershipType?: string | null; since?: string | null }
type WalletLinks = { url: string; appleUrl: string; googleUrl: string }

function CardFront({ name, expires, membershipType, since }: CardProps) {
  const memberSince = since && !Number.isNaN(Date.parse(since))
    ? new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(since))
    : null
  return (
    <div className="membership-print-card membership-card-front" aria-label="Membership card front">
      <dl className="membership-card-details">
        <div><dt>Membership Type:</dt><dd>{membershipType || "Active membership"}</dd></div>
        <div><dt>Name:</dt><dd>{name || "Bike Easy member"}</dd></div>
        {memberSince && <div><dt>Member Since:</dt><dd>{memberSince}</dd></div>}
        {expires && <div><dt>Expires On:</dt><dd>{expires.slice(0, 10)}</dd></div>}
      </dl>
      <div className="membership-card-logo-band">
        <img src="/brand/bike-easy-purple-reversed.png" alt="Bike Easy" width={764} height={255} />
      </div>
    </div>
  )
}

export function MembershipCard(props: CardProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [links, setLinks] = useState<WalletLinks | null>(null)

  async function prepare() {
    setBusy(true)
    setError(null)
    try {
      const response = await createMembershipCard(props.email)
      if ("error" in response) setError(response.error)
      else setLinks(response)
    } catch {
      setError("We couldn't connect. Please try again shortly.")
    } finally { setBusy(false) }
  }

  return (
    <section className="mt-5 space-y-3 border-t border-bike-green/30 pt-4" aria-label="Membership card preview">
      <h4 className="font-subheading font-semibold text-bike-green-dark">Take your membership with you</h4>
      <p className="text-sm text-bike-green-dark">Save your card to Apple Wallet or Google Wallet, or print a copy.</p>
      <div className="membership-card-preview"><CardFront {...props} /></div>
      {links ? (
        <div className="space-y-3">
          <p role="status" className="text-sm">Your card is ready. Choose your wallet.</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild className="bg-black text-white hover:bg-neutral-800">
              <a href={links.appleUrl}><Wallet aria-hidden="true" />Add to Apple Wallet</a>
            </Button>
            <Button asChild className="bg-black text-white hover:bg-neutral-800">
              <a href={links.googleUrl} target="_blank" rel="noopener noreferrer"><Wallet aria-hidden="true" />Add to Google Wallet<span className="sr-only"> (opens in a new tab)</span></a>
            </Button>
          </div>
          <a className="block text-sm underline underline-offset-4" href={links.url} target="_blank" rel="noopener noreferrer">Save on another device<span className="sr-only"> (opens in a new tab)</span></a>
        </div>
      ) : (
        <Button type="button" onClick={() => void prepare()} disabled={busy} className="bg-bike-blue text-white hover:bg-bike-blue-dark">
          {busy ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Wallet aria-hidden="true" />}
          {busy ? "Preparing your card…" : "Prepare wallet card"}
        </Button>
      )}
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      <div><Button type="button" variant="outline" onClick={() => window.print()}><Printer aria-hidden="true" />Print / Save as PDF</Button></div>
      {typeof document !== "undefined" && createPortal(
        <div className="membership-print-sheet">
          <CardFront {...props} />
          <div className="membership-print-card membership-card-back" aria-label="Membership card back">
            <p>Bike Easy relies on your support to make bicycling easy, safe, and fun for everyone in Greater New Orleans.</p>
            <p>Visit BIKEEASY.ORG for more information</p>
            <p>info@bikeeasy.org</p>
          </div>
          <p className="membership-print-note">Front and back · Print at 100% / actual size · 3½ × 2 inches<br />Membership checked {new Date().toLocaleDateString("en-US")}. Printed cards do not update automatically.</p>
        </div>, document.body)}
    </section>
  )
}
