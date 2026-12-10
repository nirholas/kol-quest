# Getting started with KolQuest

KolQuest is a KOL leaderboard and smart money wallet tracker for Solana and BSC. This repository holds the scrapers, a Next.js web app, a standalone REST API and an MCP server.

## Prerequisites

- Node.js 20.9 or newer (Next.js 16 requires it). Node 22 or 24 LTS is recommended.
- PostgreSQL for the web app (local or hosted).
- Bun, only for the standalone REST API (`bun api/index.ts`) and the MCP server (`bun mcp/index.ts`).
- Chromium through Playwright, only for the scrapers.

## Install

```bash
git clone https://github.com/nirholas/kol-quest.git
cd kol-quest
npm install
```

## Run the standalone API

The repository ships `output/kolscan-leaderboard.json`, so the API works straight after cloning:

```bash
bun api/index.ts
curl "http://localhost:3002/api/top?timeframe=7&limit=5"
```

The [API reference](./api-reference.md) lists every endpoint.

## Run the web app

```bash
cp site/.env.example site/.env      # set DATABASE_URL and AUTH_SECRET
cd site && npm install
npm run db:push
npm run dev
```

The app is then available at http://localhost:3000. From the repository root, `npm run dev` installs the `site/` dependencies when they are missing and starts the same dev server.

## Run the MCP server

```bash
bun mcp/index.ts
```

See the [MCP server guide](./mcp-server.md) for the client configuration and the tool list.

## Commands

| Command | Runs |
|---|---|
| `npm run dev` | `cd site && npm run dev` |
| `npm run build` | `cd site && npm run build` |
| `npm run api` | `bun api/index.ts` |
| `npm run mcp` | `bun mcp/index.ts` |
| `npm run scrape` | `node scrape.js` (KolScan leaderboard) |
| `npm run scrape:axiom` | `node scrape-axiom.js` (GMGN smart money wallets) |
| `cd site && npm test` | the `node:test` suite for the x402 gate and page metadata |

## Next steps

- [Examples](./examples.md) shows runnable snippets.
- The [README](https://github.com/nirholas/kol-quest#readme) is the complete reference.
- Found a problem? [Open an issue](https://github.com/nirholas/kol-quest/issues).
