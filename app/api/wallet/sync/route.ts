import { createHash, timingSafeEqual } from "node:crypto"
import { checkMembership } from "@/app/actions/membership"
import { syncWallets } from "@/app/lib/wallet-sync"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const secret = process.env.WALLET_SYNC_SECRET
  const supplied = request.headers.get("authorization") || ""
  const hash = (value: string) => createHash("sha256").update(value).digest()
  if (!secret || secret.length < 32 || !process.env.WALLETWALLET_API_KEY || !timingSafeEqual(hash(supplied), hash(`Bearer ${secret}`))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }
  try { return Response.json(await syncWallets(checkMembership)) }
  catch { return Response.json({ error: "Wallet sync failed" }, { status: 500 }) }
}
