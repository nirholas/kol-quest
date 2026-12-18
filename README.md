<div align="center"> 

<img src="assets/hero-banner.svg" alt="KolQuest: Smart Wallet Intelligence" width="100%"/>

<br/>
<br/>

# KolQuest

**KolQuest is a KOL leaderboard and smart money wallet tracker for Solana and BSC.** It collects the KolScan leaderboard and GMGN smart money wallets and serves them through a web app, a REST API and an MCP server that AI assistants can query.

Track the best traders. Monitor smart money moves in real time. Discover new tokens before they run.

**Live:** [kol.quest on Render](https://kol-quest.onrender.com/) · **kol.quest:** [kol.quest](https://kol.quest) · **Docs:** [kol.quest Docs](https://kol-quest.onrender.com/docs)

<br/>

[![Repo](https://img.shields.io/badge/GitHub-kol--quest-1D9BF0?style=for-the-badge&logo=github&logoColor=white)](https://github.com/nirholas/kol-quest)
[![Next.js](https://img.shields.io/badge/Next.js_16-black?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://typescriptlang.org)

</div>

<br/>

<img src="assets/divider.svg" width="100%" />

<br/>

## Quick Start

The scraped KolScan leaderboard ships in the repository (`output/kolscan-leaderboard.json`), so the standalone REST API works straight after cloning. You need [Bun](https://bun.sh) for it.

```bash
git clone https://github.com/nirholas/kol-quest.git
cd kol-quest
npm install
bun api/index.ts     # REST API on http://localhost:3002
```

```bash
curl "http://localhost:3002/api/top?timeframe=7&limit=5"
curl "http://localhost:3002/api/leaderboard?timeframe=1&sort=winrate&limit=10"
```

To run the full web app (PostgreSQL required) or the MCP server for AI assistants, see [Getting Started](#getting-started) and [MCP Server](#mcp-server-ai-integration). The hosted version is at [kol.quest](https://kol.quest).

<br/>

<img src="assets/divider.svg" width="100%" />

<br/>

## Features

<table>
<tr>
<td width="50%">

<img src="assets/features-leaderboard.svg" alt="Leaderboards" width="100%"/>

**Multi-source KOL rankings** across daily, weekly, and monthly timeframes. KolScan profit leaders, GMGN smart money wallets, win rate filters, and a unified All Solana view that merges every data source.

</td>
<td width="50%">

<img src="assets/features-realtime.svg" alt="Real-Time Tracking" width="100%"/>

**Live trade feeds** from smart money wallets as they happen. Token discovery, wallet monitoring, buy/sell streams with P&L: three real-time views for different tracking styles.

</td>
</tr>
<tr>
<td width="50%">

<img src="assets/features-community.svg" alt="Community" width="100%"/>

**Community-driven wallet discovery.** Submit wallets, vouch for others' finds, and browse approved submissions. Full moderation workflow with admin controls.

</td>
<td width="50%">

<img src="assets/features-auth.svg" alt="Multi-Chain Auth" width="100%"/>

**Sign in with your wallet.** Solana (ed25519), Ethereum (EIP-191/SIWE), or traditional email, all powered by Better-Auth with role-based access control.

</td>
</tr>
</table>

<br/>

<img src="assets/divider.svg" width="100%" />

<br/>

## Architecture

<div align="center">
<img src="assets/architecture.svg" alt="Architecture Diagram" width="100%"/>
</div>

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐     ┌──────────────────┐
│  DATA SOURCES   │     │    INGESTION     │     │    STORAGE      │     │   APPLICATION    │
│                 │     │                  │     │                 │     │                  │
│  KolScan.io     │────>│  scrape.js       │────>│  JSON files     │────>│  Next.js 16      │
│  GMGN API       │────>│  scrape-axiom.js │     │  (leaderboard,  │     │  (React 18, TS)  │
│  X / Twitter    │────>│  scrape-x.js     │     │   wallets, X)   │     │                  │
│                 │     │                  │     │                 │     │  Leaderboards    │
│                 │     │  ingest-trades   │────>│  PostgreSQL     │────>│  Tracking        │
│                 │     │  (batch + poll)  │     │  (trades,       │     │  Feed            │
│                 │     │                  │     │   submissions,  │     │  Community       │
│                 │     │                  │     │   watchlists,   │     │  Auth            │
│                 │     │                  │     │   users)        │     │                  │
└─────────────────┘     └──────────────────┘     └─────────────────┘     └──────────────────┘
                                                                               │
                                                                               │
                                                        ┌──────────────────────┴──────────┐
                                                        │                                 │
                                                  ┌─────┴──────┐                ┌─────────┴──────┐
                                                  │  Bun API   │                │  MCP Server    │
                                                  │  :3002     │                │  (stdio)       │
                                                  │  REST/JSON │                │  AI assistants │
                                                  └────────────┘                └────────────────┘
```

### Data Flow

**Static Data (JSON files):** Scrapers run on-demand, writing JSON to disk. The Next.js app reads these files at request time. If local files are missing, it falls back to GitHub raw URLs so the app works without running scrapers.

**Dynamic Data (PostgreSQL):** Trade ingestion writes trade records to the database. User data (accounts, sessions, watchlists, submissions) lives entirely in PostgreSQL via Drizzle ORM.

**Merge Strategy:** The All Solana view merges KolScan + GMGN data into a unified `UnifiedWallet` format, deduplicated by wallet address with GMGN data taking priority.

<br/>

<img src="assets/divider.svg" width="100%" />

<br/>

## Tech Stack

<div align="center">
<img src="assets/tech-stack.svg" alt="Tech Stack" width="820"/>
</div>

<br/>

| Layer | Technology |
|:------|:-----------|
| **Framework** | Next.js 16, React 18, TypeScript |
| **Styling** | Tailwind CSS, custom dark design system |
| **Database** | PostgreSQL + Drizzle ORM |
| **Auth** | Better-Auth (email, Solana, Ethereum) |
| **Scraping** | Playwright |
| **Crypto** | TweetNaCl, bs58, ethers.js |
| **Data** | KolScan API, GMGN API, X/Twitter |
| **API** | Next.js API Routes + Bun REST API (port 3002) |
| **AI Integration** | MCP Server (Model Context Protocol) |

<br/>

<img src="assets/divider.svg" width="100%" />

<br/>

## Getting Started

### Prerequisites

- **Node.js 20.9+** (required by Next.js 16; Node 22 or 24 LTS recommended)
- **PostgreSQL** (local or hosted, for the web app)
- **Chromium** (for scrapers, installed via Playwright)
- **Bun** (optional, runs the standalone REST API and the MCP server)

### Install

```bash
# Clone the repo
git clone https://github.com/nirholas/kol-quest.git
cd kol-quest

# Root dependencies (scrapers)
npm install

# Site dependencies (Next.js app)
cd site && npm install && cd ..

# Playwright for scraping
npx playwright install chromium
sudo npx playwright install-deps chromium   # Linux only
```

Or use the setup script:

```bash
npm run setup
```

### Configure

```bash
cp site/.env.example site/.env
```

| Variable | Required | Description |
|:---------|:---------|:------------|
| `DATABASE_URL` | Yes | PostgreSQL connection string: `postgres://user:pass@host:5432/dbname` |
| `AUTH_SECRET` | Yes | Random secret for session signing. Generate with `openssl rand -hex 32` |
| `NEXT_PUBLIC_URL` | Recommended | Your app's public URL. Default: `http://localhost:3000` |
| `NEXT_PUBLIC_BETTER_AUTH_URL` | Recommended | Auth URL (usually same as above) |
| `ADMIN_USERNAME` | Optional | Username that auto-promotes to admin on first login |
| `GMGN_TOKEN` | Optional | Bearer token for GMGN API (used by trade polling) |

### Database Setup

```bash
cd site
npm run db:push        # Push schema directly (development)
npm run db:generate    # Generate migration SQL from schema changes
npm run db:migrate     # Apply pending migrations (production)
```

This creates all tables: `user`, `session`, `account`, `verification`, `wallet_submission`, `wallet_vouch`, `wallet_address`, `trade`, `watchlist`.

### Scrape Data

Before the app has anything to display, scrape the data sources:

```bash
npm run scrape          # KolScan KOL leaderboard (~472 wallets)
npm run scrape:axiom    # GMGN smart money wallets (Solana + BSC)
npm run scrape:x        # X/Twitter profiles for KOL social data
```

Copy fresh data to the Next.js app:

```bash
cp output/kolscan-leaderboard.json site/data/
cp solwallets.json site/data/
cp bscwallets.json site/data/
```

> **Note:** If local files are missing, the app falls back to GitHub raw URLs, so you can skip scraping entirely and use the last committed data.

### Run

```bash
# Development
npm run dev

# Production
cd site && npm run build && npm start
```

Open [http://localhost:3000](http://localhost:3000).

### First Admin User

1. Sign up with the username matching `ADMIN_USERNAME` in your `.env`
2. The bootstrap endpoint auto-promotes that user to admin
3. Admin can approve/reject community wallet submissions at `/admin/submissions`

<br/>

<img src="assets/divider.svg" width="100%" />

<br/>

## API Reference

KolQuest exposes two API surfaces for programmatic access.

### Next.js API Routes

Base URL: your app URL (e.g. `http://localhost:3000`)

#### Trades: `GET /api/trades`

Query trade activity with cursor-based pagination. On the hosted site at kol.quest every `/api/*` data route is gated by [x402](https://www.x402.org) v2: a request costs 0.01 USDC on Base (`exact` scheme), and one without payment gets HTTP 402 with a `PAYMENT-REQUIRED` header. Signed-in users and visitors browsing the site's pages use it free. A self-hosted app can turn the gate off with `X402_ENABLED=false`; going live with payments is described in [MAINNET.md](MAINNET.md).

| Param | Type | Description | Default |
|:------|:-----|:------------|:--------|
| `chain` | string | `"sol"`, `"bsc"`, or omit for all | all |
| `wallet` | string | Filter by wallet address | none |
| `type` | string | `"buy"` or `"sell"` | all |
| `limit` | number | 1-200 | 50 |
| `cursor` | string | ISO timestamp for pagination | none |

```bash
# Recent trades
curl 'http://localhost:3000/api/trades?limit=10'

# Solana buys only
curl 'http://localhost:3000/api/trades?chain=sol&type=buy'

# Specific wallet with pagination
curl 'http://localhost:3000/api/trades?wallet=CyaE1Vxv...&cursor=2025-01-15T12:30:00.000Z'
```

<details>
<summary>Response example</summary>

```json
{
  "trades": [
    {
      "id": "...",
      "walletAddress": "...",
      "walletLabel": "DegenKing",
      "walletTags": "[\"kol\",\"smart_degen\"]",
      "chain": "sol",
      "type": "buy",
      "tokenAddress": "...",
      "tokenSymbol": "BONK",
      "tokenName": "Bonk",
      "tokenLogo": "https://...",
      "amountUsd": 12420.50,
      "amountToken": 50000000,
      "priceUsd": 0.000248,
      "realizedProfit": 3200.00,
      "realizedProfitPnl": 0.35,
      "txHash": "...",
      "source": "gmgn",
      "tradedAt": "2025-01-15T12:30:00.000Z"
    }
  ],
  "nextCursor": "2025-01-15T12:29:00.000Z"
}
```

</details>

#### Submissions: `GET /api/submissions`

List all approved community wallet submissions. Same x402 gate as above.

#### Submissions: `POST /api/submissions`

Submit a new wallet for community review. Auth required, rate limited to 12/hour per user.

| Field | Required | Validation |
|:------|:---------|:-----------|
| `walletAddress` | Yes | Trimmed string |
| `chain` | Yes | `"solana"` or `"bsc"` |
| `label` | Yes | 2-80 characters |
| `notes` | No | Max 800 characters |
| `twitter` | No | HTTPS URL |
| `telegram` | No | HTTPS URL |

#### Watchlist: `GET /api/watchlist`

Get the authenticated user's watchlisted wallets. Auth required.

#### Watchlist: `POST /api/watchlist`

Add a wallet to the watchlist. Auth required.

#### Watchlist: `PATCH /api/watchlist`

Update label or group for a watchlisted wallet. Auth required.

#### Watchlist: `DELETE /api/watchlist`

Remove a wallet from the watchlist. Auth required.

#### Admin: `GET /api/submissions/pending`

List pending submissions. Admin only.

#### Admin: `POST /api/submissions/[id]/approve` | `POST /api/submissions/[id]/reject`

Approve or reject a pending submission. Admin only.

---

### Bun REST API (Standalone)

A lightweight read-only REST API server powered by Bun, running independently on port 3002. Ideal for integrations, bots, and external tools that need fast access to wallet data without the full Next.js app.

```bash
bun api/index.ts
# or
npm run api
```

All endpoints are `GET`, return JSON and have CORS enabled. The port comes from `API_PORT` (default `3002`). `page` is 1-indexed and `limit` is capped at 500 (default 50) on the list endpoints.

| Endpoint | Description |
|:---------|:------------|
| `GET /health` | Health check with entry counts per source. |
| `GET /api/leaderboard` | Paginated KolScan leaderboard. Params: `timeframe` (`1`, `7` or `30`), `sort` (`profit`, `wins`, `losses`, `winrate`, `name`), `order`, `page`, `limit`, `search`. |
| `GET /api/wallets` | All unique KolScan wallet addresses. |
| `GET /api/wallet/:address` | Stats, per-timeframe rankings and profile links for one KolScan wallet. |
| `GET /api/top` | Top performers for one timeframe. Params: `timeframe` (default `1`), `sort` (default `profit`), `limit` (1-100, default 10). |
| `GET /api/stats` | Aggregate statistics across the KolScan data. |
| `GET /api/export/gmgn` | KolScan wallets in GMGN bulk-import format (`address`, `label`). |
| `GET /api/gmgn/sol` | GMGN Solana smart money wallets. Params: `category` (`smart_degen`, `kol`, `snipe_bot`, `launchpad_smart`, `fresh_wallet`), `sort` (default `realized_profit_7d`), `order`, `page`, `limit`, `search`. |
| `GET /api/gmgn/bsc` | GMGN BSC smart money wallets. Same params as `/api/gmgn/sol`. |
| `GET /api/gmgn/wallet/:address` | Complete GMGN data for one wallet, including PnL breakdowns. |
| `GET /api/gmgn/categories` | Wallet counts per category. Param: `chain` (`sol` or `bsc`, default `sol`). |
| `GET /api/gmgn/stats` | Aggregate GMGN statistics with the top performers per chain. |

Full parameter and response details are in [docs/api-reference.md](docs/api-reference.md).

<br/>

<img src="assets/divider.svg" width="100%" />

<br/>

## MCP Server (AI Integration)

KolQuest includes a [Model Context Protocol](https://modelcontextprotocol.io) server that exposes wallet intelligence to AI assistants like **Claude**, **GitHub Copilot**, **Cursor**, and any MCP-compatible client.

```bash
bun mcp/index.ts
# or
npm run mcp
```

The server communicates over JSON-RPC via stdio (newline-delimited JSON on stdin/stdout).

### Claude Desktop Configuration

Add to `~/.config/claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "kolquest": {
      "command": "bun",
      "args": ["mcp/index.ts"],
      "cwd": "/path/to/kol-quest"
    }
  }
}
```

### Available Tools

| Tool | Description |
|:-----|:------------|
| `kolscan_leaderboard` | Get KolScan KOL leaderboard ranked by profit, win rate, or other metrics. Supports timeframe, sort, order, limit, and search params. |
| `kolscan_wallet` | Get detailed data for a specific KolScan wallet, total profit, wins, losses, win rate, per-timeframe breakdowns, external links. |
| `gmgn_wallets` | Get GMGN smart money wallets for Solana or BSC. Filter by category (`smart_degen`, `kol`, `snipe_bot`, etc.), sort by profit or win rate. |
| `gmgn_wallet_detail` | Get complete GMGN data for a specific wallet, chain, category, tags, balance, PnL by timeframe, buy/sell counts, win rates. |
| `wallet_stats` | Aggregate statistics across all data sources, total wallet counts, category breakdowns, combined totals. |
| `search_wallets` | Search across all data sources simultaneously (KolScan + GMGN SOL + GMGN BSC) by name, address, or Twitter handle. |

### Example Prompts

With the MCP server connected, you can ask an AI assistant things like:

- *"Who are the top 5 most profitable KOLs today?"*
- *"Look up wallet CyaE1Vxv..., what's their win rate?"*
- *"Show me GMGN smart degen wallets on Solana sorted by 7d profit"*
- *"Search for any wallets associated with @CryptoWhale on Twitter"*
- *"Give me overall stats across all data sources"*

<br/>

<img src="assets/divider.svg" width="100%" />

<br/>

## Authentication

KolQuest supports three sign-in methods via [Better-Auth](https://www.better-auth.com/):

| Method | Plugin | How It Works |
|:-------|:-------|:-------------|
| **Email / Password** | `username()` | Standard username (3-20 chars) + password (8+ chars) |
| **Solana Wallet** | Custom `solanaWallet()` | ed25519 signature verification via TweetNaCl. Nonce-based challenge-response with 5-minute expiry. |
| **Ethereum Wallet** | `siwe()` | EIP-191 / SIWE signature verification via ethers.js. MetaMask-compatible. |

All three methods create the same session/user records, the rest of the app doesn't care how the user authenticated.

**Roles:** `user` (default) and `admin`. The first user matching `ADMIN_USERNAME` is auto-promoted.

<br/>

<img src="assets/divider.svg" width="100%" />

<br/>

## Database Schema

PostgreSQL with Drizzle ORM. Schema defined in `site/drizzle/db/schema.ts`.

| Table | Purpose |
|:------|:--------|
| `user` | Core user accounts (id, name, email, role, username) |
| `session` | Active sessions with expiry, IP, user agent |
| `account` | Linked auth providers (credential, siwe, solana-wallet) |
| `verification` | Email verification tokens |
| `wallet_submission` | Community-submitted wallets with moderation status |
| `wallet_vouch` | Community votes on submissions (one per user per submission) |
| `wallet_address` | User-linked wallet addresses |
| `trade` | Trade activity records from smart wallets (buy/sell, PnL, token data) |
| `watchlist` | User-saved wallet watchlist with custom labels and groups |

All foreign keys cascade on delete, removing a user cleans up all their data.

<br/>

<img src="assets/divider.svg" width="100%" />

<br/>

## Scrapers

Playwright-based scrapers collect data from three external sources. All scrapers live in the project root.

| Scraper | Command | Source | Output |
|:--------|:--------|:-------|:-------|
| `scrape.js` | `npm run scrape` | KolScan leaderboard | `output/kolscan-leaderboard.json` (~472 wallets, 3 timeframes) |
| `scrape-axiom.js` | `npm run scrape:axiom` | GMGN / Axiom smart wallets | `output/axiom-smart-wallets.json` |
| `scrape-x-profiles.js` | `npm run scrape:x` | X/Twitter profiles | `site/data/x-profiles.json` (8 concurrent workers, 7-day cache, resumable) |
| `scrape-gmgn-x-tracker.js` | `npm run scrape:x-tracker` | GMGN X tracker accounts | `site/data/gmgn-x-tracker.json` |

### Trade Ingestion

Trade data is ingested into PostgreSQL via `site/scripts/ingest-trades.ts`:

```bash
cd site
npm run ingest          # Batch import from JSON wallet files
npm run ingest:poll     # Poll GMGN API for recent trade activity
```

**Batch import** reads `solwallets.json` / `bscwallets.json` and creates trade records from wallet holdings. **Live polling** hits the GMGN API for each wallet's recent activities (10 wallets in parallel, 2s delay between batches). Both modes use `onConflictDoNothing` for safe re-runs.

For continuous data, set up polling as a cron job:

```bash
*/15 * * * * cd /path/to/kol-quest/site && npx tsx scripts/ingest-trades.ts poll >> /var/log/kolquest-trades.log 2>&1
```

<br/>

<img src="assets/divider.svg" width="100%" />

<br/>

## Pages & Features

### Public

| Route | Description |
|:------|:------------|
| `/` | Landing page with stats overview and top wallets from each source |
| `/leaderboard` | KolScan KOL rankings, sortable, searchable, exportable (CSV/JSON). Daily/Weekly/Monthly tabs |
| `/top-performers` | KolScan leaderboard pre-sorted by win rate |
| `/most-profitable` | KolScan leaderboard pre-sorted by profit |
| `/gmgn-sol` | GMGN Solana smart money wallets with category badges and PnL breakdowns |
| `/bsc` | GMGN BSC wallets, same layout as Solana |
| `/all-solana` | Unified leaderboard merging KolScan and GMGN wallets, deduplicated by address |
| `/all-wallets` | Every tracked wallet in one view, across KolScan, GMGN categories and Polymarket traders |
| `/smart-money` | Activity from known smart money wallets: buys, sells and accumulation signals |
| `/trending` | Trending tokens aggregated from several market data sources, with trending scores |
| `/polymarket` | Top Polymarket prediction market traders by PnL, volume and win rate |
| `/wallet/[address]` | KolScan wallet detail, stats, rankings, X profile, PnL calendar, sparklines |
| `/gmgn-wallet/[address]` | GMGN wallet detail, PnL by timeframe, trading stats, distribution chart |
| `/community` | Approved community-submitted wallets |
| `/calendar` | PnL calendar heatmap across all tracked wallets |
| `/docs` | API Playground, REST API reference, MCP setup guide |

### Authenticated

| Route | Description |
|:------|:------------|
| `/track` | Real-time token discovery, new tokens being traded by smart wallets |
| `/monitor` | Live activity feed from smart money wallets |
| `/tracker` | Personal wallet watchlist with custom groups |
| `/feed` | Real-time trade stream with auto-refresh (15s polling, cursor-based infinite scroll) |
| `/submit` | Wallet submission form (rate-limited to 12/hour) |
| `/admin/submissions` | Admin-only moderation panel for pending submissions |

<br/>

<img src="assets/divider.svg" width="100%" />

<br/>

## Project Structure

```
kol-quest/
├── api/
│   └── index.ts              # Bun REST API server (port 3002)
├── mcp/
│   └── index.ts              # MCP server for AI assistants
├── scrape.js                 # KolScan leaderboard scraper
├── scrape-axiom.js           # GMGN/Axiom smart wallet scraper
├── scrape-x-profiles.js      # X/Twitter profile scraper
├── scrape-gmgn-x-tracker.js  # GMGN X tracker accounts scraper
├── solwallets.json           # GMGN Solana wallet data
├── bscwallets.json           # GMGN BSC wallet data
├── output/                   # Scraper output directory
├── docs/                     # Extended documentation
│   ├── api-reference.md      # Full API reference
│   ├── architecture.md       # System design & data flow
│   ├── authentication.md     # Auth flows & session management
│   ├── database.md           # Schema, tables, indexes
│   ├── deployment.md         # Production hosting guide
│   ├── deploy-cloudflare.md  # Live kol.quest hosting (Cloud Run + Cloudflare)
│   ├── features.md           # Every page and feature
│   ├── mcp-server.md         # MCP server setup & tools
│   ├── scrapers.md           # Scraper details & output formats
│   └── trade-ingestion.md    # Batch import & live polling
└── site/                     # Next.js application
    ├── app/
    │   ├── layout.tsx        # Root layout, nav, footer
    │   ├── page.tsx          # Homepage
    │   ├── api/              # Next.js API routes
    │   │   ├── auth/         # Better-Auth catch-all
    │   │   ├── submissions/  # CRUD + moderation
    │   │   ├── trades/       # Trade queries + ingestion
    │   │   ├── watchlist/    # User watchlist CRUD
    │   │   └── admin/        # Admin bootstrap
    │   └── components/       # Shared UI components
    ├── drizzle/
    │   └── db/
    │       ├── schema.ts     # Database table definitions
    │       └── index.ts      # DB connection
    ├── lib/
    │   ├── auth.ts           # Better-Auth configuration
    │   ├── auth-client.ts    # Client-side auth hooks
    │   ├── data.ts           # Data loading (JSON + GitHub fallback)
    │   ├── types.ts          # TypeScript interfaces
    │   ├── solana-auth-plugin.ts  # Custom Solana wallet auth
    │   └── rate-limit.ts     # In-memory rate limiter
    ├── scripts/
    │   └── ingest-trades.ts  # Trade data import/poll
    └── data/                 # Local data files (JSON)
```

<br/>

<img src="assets/divider.svg" width="100%" />

<br/>

## Scripts

| Command | Description |
|:--------|:------------|
| `npm run scrape` | Scrape KolScan leaderboard |
| `npm run scrape:axiom` | Pull GMGN smart money data |
| `npm run scrape:x` | Scrape X/Twitter KOL profiles |
| `npm run scrape:x-tracker` | Scrape GMGN X tracker accounts |
| `npm run dev` | Start Next.js dev server |
| `npm run build` | Build for production |
| `npm run api` | Start standalone Bun REST API on port 3002 |
| `npm run mcp` | Start MCP server for AI assistants |
| `npm run setup` | Install all dependencies + Playwright |
| `cd site && npm run ingest` | Bulk import trades from JSON |
| `cd site && npm run ingest:poll` | Poll GMGN API for live trades |
| `cd site && npm run db:push` | Push schema to database |
| `cd site && npm run db:generate` | Generate migration SQL |
| `cd site && npm run db:migrate` | Apply pending migrations |

<br/>

<img src="assets/divider.svg" width="100%" />

<br/>

## Deployment

### Production (Cloud Run + Cloudflare)

The `site/` app runs on Render from [`render.yaml`](render.yaml) ([kol-quest.onrender.com](https://kol-quest.onrender.com/)), fronted for [kol.quest](https://kol.quest) by the Cloudflare Worker in [`deploy/cloudflare-proxy/`](deploy/cloudflare-proxy/). [docs.kol.quest](https://docs.kol.quest) is the `docs/` folder on Cloudflare Pages. Redeploy commands, secrets, and rollback steps are in [docs/deploy-cloudflare.md](docs/deploy-cloudflare.md). Turning on paid API access (payee, facilitator, first real payment) is in [MAINNET.md](MAINNET.md).

### Self-Hosted

```bash
cd site && npm run build && PORT=3000 npm start
```

Run behind a reverse proxy (nginx, Caddy) for production.

### Docker

```dockerfile
FROM node:20-slim
WORKDIR /app
COPY site/package*.json ./
RUN npm ci
COPY site/ ./
RUN npm run build
EXPOSE 3000
CMD ["npm", "start"]
```

### Data Pipeline in Production

```bash
# Cron: scrape KolScan daily
0 6 * * * cd /path/to/kol-quest && node scrape.js

# Cron: scrape GMGN daily
0 7 * * * cd /path/to/kol-quest && node scrape-axiom.js

# Cron: scrape X profiles weekly
0 8 * * 0 cd /path/to/kol-quest && node scrape-x-profiles.js

# Cron: poll trades every 15 minutes
*/15 * * * * cd /path/to/kol-quest/site && npx tsx scripts/ingest-trades.ts poll
```

Alternatively, commit scraped JSON files to the repo and let the app fetch them from GitHub raw URLs.

<br/>

<img src="assets/divider.svg" width="100%" />

<br/>

## Data Sources

<table>
<tr>
<td align="center" width="33%">

**KolScan**

KOL wallet rankings, profit/loss tracking, win rates across timeframes

</td>
<td align="center" width="33%">

**GMGN**

Smart money wallet discovery, on-chain trade data, PnL analytics

</td>
<td align="center" width="33%">

**X / Twitter**

KOL social profiles, follower data, verification status

</td>
</tr>
</table>

<br/>

<img src="assets/divider.svg" width="100%" />

<br/>

## FAQ

**What is KolQuest?**
A KOL (key opinion leader) leaderboard and smart money wallet tracker for Solana and BSC. It combines the KolScan leaderboard and GMGN smart money wallets with trade feeds, wallet watchlists and PnL views, and exposes the data through a web app at [kol.quest](https://kol.quest), a REST API and an MCP server.

**Where does the data come from?**
KolScan (leaderboard rankings by profit, wins and losses over daily, weekly and monthly timeframes), GMGN (smart money wallets, categories and PnL) and X/Twitter profile metadata. The scrapers are listed under [Scrapers](#scrapers). Wallet names, handles and addresses are scraped third-party content.

**How is the composite score on the site computed?**
`calcCompositeScore` in `site/lib/leaderboard-aggregator.ts` starts from an average-rank component (60 minus 0.12 per rank position after the first, floored at 0), adds 10 points per verified source (capped at 20), 5 points when a Twitter profile is known, up to 10 points for total PnL (a log scale), and up to 5 points for an average win rate above 50%, then clamps the result to 0-100. It ranks wallets against each other in the aggregated views. It is not investment advice.

**Does it need an API key?**
The standalone Bun API and the MCP server need no key and read the committed JSON files. The web app needs a PostgreSQL `DATABASE_URL` and an `AUTH_SECRET`. The optional data fetchers read keys such as `HELIUS_API_KEY` and `BIRDEYE_API_KEY` from `.env`, and skip a source when its key is missing (see `.env.example`).

**Is it free? What does the API cost?**
Browsing [kol.quest](https://kol.quest) is free. On the hosted site, programmatic `/api/*` requests are charged 0.01 USDC on Base through x402 v2; signed-in users and the site's own pages are not charged. Paid access is off until the operator sets a payee, network and facilitator ([MAINNET.md](MAINNET.md)); until then those requests get HTTP 503. The standalone Bun API you run yourself has no payment gate. The source code is proprietary and all rights are reserved (see [LICENSE](LICENSE)), so running or redistributing it needs the copyright owner's permission.

**How do I use it from Claude or another AI assistant?**
Run `bun mcp/index.ts` and register it as an MCP server in your client. The Claude Desktop configuration is in [MCP Server](#mcp-server-ai-integration). The repository also contains a Claude Code plugin under `plugins/kol-quest/`.

**Which node and runtime versions are supported?**
Node.js 20.9 or newer for the Next.js 16 app, and Bun for the standalone API and the MCP server.

<br/>

<img src="assets/divider.svg" width="100%" />

<br/>

## Documentation

For deeper dives, see the [docs/](docs/) folder:

| Doc | Description |
|:----|:------------|
| [API Reference](docs/api-reference.md) | Full Next.js API routes + Bun REST API with request/response examples |
| [Architecture](docs/architecture.md) | System design, data flow, project structure, key design decisions |
| [Authentication](docs/authentication.md) | Email, Solana (ed25519), Ethereum (SIWE) auth flows with sequence diagrams |
| [Database](docs/database.md) | Complete schema with all columns, types, indexes, and entity relationships |
| [Deployment](docs/deployment.md) | Production build, self-hosted, Docker, cron pipeline |
| [Cloud Run + Cloudflare](docs/deploy-cloudflare.md) | How kol.quest and docs.kol.quest are hosted, redeployed, and rolled back |
| [Features](docs/features.md) | Every page and feature in the app |
| [MCP Server](docs/mcp-server.md) | Full MCP tool reference with parameters and example conversations |
| [Scrapers](docs/scrapers.md) | Scraper internals, output formats, resumption, rate limiting |
| [Trade Ingestion](docs/trade-ingestion.md) | Batch import, live polling, trade schema, deduplication |

<br/>

<img src="assets/divider.svg" width="100%" />

<br/>

<div align="center">

Proprietary. Copyright 2026 nirholas. All rights reserved. See [LICENSE](LICENSE).

Built with data from [KolScan](https://kolscan.io) and [GMGN](https://gmgn.ai)

</div>

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=nirholas/kol-quest&type=Date)](https://www.star-history.com/#nirholas/kol-quest&Date)

<!-- nirholas:watermark -->

---

<p align="center">
  Built by <a href="https://github.com/nirholas"><b>nirholas</b></a> · <a href="https://x.com/nichxbt">@nichxbt</a> · <a href="https://github.com/nirholas">github.com/nirholas</a>
</p>

<!-- /nirholas:watermark -->
