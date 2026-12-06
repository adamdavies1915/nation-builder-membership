# NationBuilder Membership Checker

[![Deployed on Vercel](https://img.shields.io/badge/Deployed%20on-Vercel-black?style=for-the-badge&logo=vercel)](https://vercel.com/adamdavies1915s-projects/v0-nation-builder-app)
[![Built with v0](https://img.shields.io/badge/Built%20with-v0.dev-black?style=for-the-badge)](https://v0.dev/chat/projects/fAzqaYz7JeN)

## Overview

This project allows people to check their membership status in a NationBuilder system. Built for a use case for BikeEasy but could be adapated for other orgs using nation builder. You can see it live at [BikeEasy](https://bikeeasy.org/check-your-membership/).
Users can enter their details to verify if they are currently a member. The app is designed to be simple, user-friendly, and is deployed to Coolify.

## Deployment

The project is continuously deployed and live at:

**[https://membership.cargobay.dev](https://membership.cargobay.dev)**

Coolify deploys `main` using `docker-compose.yaml`; the former `dockerize` branch is merged into `main`.

## Running Locally

To run the project locally:

1. Install dependencies:
   ```bash
   pnpm install
   # or
   npm install
   # or
   yarn install
   ```
2. Start the development server:
   ```bash
   pnpm dev
   # or
   npm run dev
   # or
   yarn dev
   ```
3. Open [http://localhost:3000](http://localhost:3000) in your browser.

## How It Works

1. Users enter their information to check their membership status.
2. The app communicates with NationBuilder to verify membership.
3. Results are displayed instantly.

## Development

This project is built with [Next.js](https://nextjs.org/) and [v0.dev](https://v0.dev). Production deployment uses the `main` branch in Coolify.

## WalletWallet preview

The active-membership result includes a Wallet and print/PDF preview for explicitly
allowed test members. It is off unless both settings are present in `.env.local`
(or the deployment's server environment):

- `WALLETWALLET_API_KEY`: WalletWallet API key. Never use a `NEXT_PUBLIC_` prefix.
- `WALLET_TEST_EMAILS`: comma-separated active member emails.

The existing NationBuilder OAuth configuration and SQLite token database must also
work. Wallet records share `DATABASE_PATH` (default `data/tokens.db`), using a separate
`wallet_records` table in the existing persistent Docker volume. Restart the server after changing
configuration. Check a listed member, prepare the card, then
choose **Add to Apple Wallet** or **Add to Google Wallet** directly in the checker.
Apple downloads the current signed `.pkpass`; Google redirects to its save screen.
Both URLs are derived from the stored serial, so existing cards need no migration and
downloads do not issue new passes. **Save on another device** retains the hosted QR
handoff. Printing uses the browser's print dialog, including Save as PDF.

Wallet branding uses Pro features: the exact brand purple (#714fa0) and the approved
wide wordmark. Pro or an active trial is required for issuance and branded updates.
Account verification on December 6, 2026 reported a trial ending December 12;
the nonprofit subscription must be activated to retain these features afterward. A card has no verification
barcode yet. Printing is a snapshot; it does not validate later membership status.

Issuance rechecks NationBuilder on the server. SQLite stores one pass per normalized
email (`wallet:pass:<sha256-email>`), reuses unchanged cards, and updates that pass
when a tester prepares it again after membership details change. The authenticated `POST /api/wallet/sync` endpoint refreshes issued cards from
NationBuilder: cancellations mark the existing card inactive/expired, and renewals
restore the same card. The private `wallet-sync` Compose service runs it daily and retries failures hourly. Set
`WALLET_SYNC_SECRET` to a random secret of at least 32 characters and supply it as a
Bearer token. Only changed cards use provider update quota; failed lookups leave cards
unchanged for retry. Wallet refreshes depend on device connectivity. Membership date-only expirations are treated
as end-of-day in America/Chicago.

A durable `pending` record prevents accidental duplicate creation after a timeout or
server failure. If a test gets stuck, inspect WalletWallet Pass Manager first. Recover
the issued pass if one exists; do not blindly delete the database reservation and retry,
which can issue another pass. Definitive 400/401/403/429 rejections release reservations.
Do not share real member install URLs publicly: they grant access to the card.

This is a restricted preview for allowlisted test emails. The email allowlist does
not verify email ownership; anyone who knows a listed email can request its card. Before the party rollout, add member email verification,
confirm provider plan eligibility, and test physical iPhone/Android saves.

"Member since" is the earliest valid `started_at` across all recorded memberships,
including expired annual memberships before a sustaining plan. Pagination is followed
until complete; missing history is not guessed. Sustaining cards without a NationBuilder
expiration remain ongoing and rely on the scheduled status sync for cancellations.

Validation: `node tests/wallet.test.cjs` exercises access restrictions, expired members,
reuse, updates, concurrent creation, ambiguous timeouts, quotas, provider URL validation,
and daylight-saving expiration handling. It mocks external services and issues no cards.

The `wallet-sync` Compose service has no public port and starts checking one minute
after container startup, then daily (hourly retries on failures). It runs only when
`WALLET_SYNC_SECRET` is configured. To run manually inside the app container, use
`node /app/scripts/sync-wallets.mjs`. Responses/logs contain counts only, not member data.

The printed card follows the supplied June 2020 visual standards (page 31): 3½ × 2
inches, purple logo band, original reversed logo, Montserrat labels and Georgia text,
with a matching back. Print at actual size. The screen previews the printable front;
Wallet uses the exact brand purple, approved wordmark, and native layout with Pro features. Asset provenance
and printing limitations are in `public/brand/README.md`.
