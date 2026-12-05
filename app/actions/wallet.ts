"use server"

import { z } from "zod"
import { checkMembership } from "./membership"
import { getWalletPass } from "../lib/wallet"

export async function createMembershipCard(email: string) {
  const input = z.object({ email: z.string().trim().email().max(254) }).safeParse({ email })
  if (!input.success) return { error: "Enter a valid email address." }
  try {
    return await getWalletPass(input.data.email, () => checkMembership(input.data.email))
  } catch {
    // Do not log member data, bearer links, API keys, or provider response bodies.
    console.error("Wallet preview request failed")
    return { error: "We couldn't finish preparing your card. Please contact the organizer before retrying." }
  }
}
