# KolQuest examples

Runnable snippets for KolQuest, a KOL leaderboard and smart money wallet tracker for Solana and BSC. See [Getting started](./getting-started.md) for prerequisites.

## Query the standalone REST API

```bash
bun api/index.ts
curl "http://localhost:3002/api/leaderboard?timeframe=7&sort=winrate&limit=10"
curl "http://localhost:3002/api/top?timeframe=1&limit=5"
curl "http://localhost:3002/api/stats"
```

## Install everything for the scrapers

```bash
git clone https://github.com/nirholas/kol-quest.git
cd kol-quest
npm install
cd site && npm install && cd ..
npx playwright install chromium
sudo npx playwright install-deps chromium   # Linux only
```

`npm run setup` runs the root install and both Playwright steps in one command.

## Configure the web app

```bash
cp site/.env.example site/.env
```

## Create the database schema

```bash
cd site
npm run db:push        # Push schema directly (development)
npm run db:generate    # Generate migration SQL from schema changes
npm run db:migrate     # Apply pending migrations (production)
```

## Refresh the scraped data

```bash
npm run scrape          # KolScan KOL leaderboard
npm run scrape:axiom    # GMGN smart money wallets (Solana + BSC)
npm run scrape:x        # X/Twitter profiles for KOL social data
```

Copy fresh data to the Next.js app:

```bash
cp output/kolscan-leaderboard.json site/data/
cp solwallets.json site/data/
cp bscwallets.json site/data/
```

## Run the web app

```bash
# Development
npm run dev

# Production
cd site && npm run build && npm start
```
