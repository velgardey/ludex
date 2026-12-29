# Browser tests with the Go API

Use Node 26, pnpm, Go, Chromium and a disposable local PostgreSQL cluster.
Install workspace dependencies first. Run each block from the repository root.

## Prepare the catalog and start the API

The example assumes local PostgreSQL on port 55432 and a role that can create
databases. Create `ludex_browser` once. Skip the first line when reusing it.

```sh
createdb -h 127.0.0.1 -p 55432 ludex_browser
export LUDEX_BROWSER_DATABASE_URL='postgresql://127.0.0.1:55432/ludex_browser?sslmode=disable'
export DATABASE_URL="$LUDEX_BROWSER_DATABASE_URL" DIRECT_URL="$LUDEX_BROWSER_DATABASE_URL"
export LUDEX_LOCAL_INVITE=LUDEX-LOCAL-BETA LUDEX_WEB_ORIGIN=http://localhost:3000
unset TMDB_API_KEY TMDB_READ_ACCESS_TOKEN TWITCH_CLIENT_ID TWITCH_CLIENT_SECRET LUDEX_AI_ENABLED
(cd apps/backend && go run ./cmd/ludex migrate)
node --input-type=module -e 'import { catalog } from "./apps/api/src/catalog/seed.ts"; console.log(JSON.stringify(catalog))' |
  (cd apps/backend && go run ./cmd/seed-browser)
(cd apps/backend && go run ./cmd/ludex serve)
```

For a Unix socket, use an absolute directory in the URL, for example
`postgresql:///ludex_browser?host=/tmp/pg&port=55432&sslmode=disable`,
and pass the same directory to `createdb -h`. Check the destination before
migrating. Only the seed command enforces the local `ludex_browser` restriction.

Seeding preserves existing rows and omits remote artwork and backdrops.
With provider credentials unset, the API searches the local catalog.
These tests do not verify live providers.

## Start the web app and run Playwright

In a second terminal, run `NEXT_PUBLIC_API_URL=http://localhost:4000/api pnpm dev`.
Once the app responds at http://localhost:3000, run the following in a third terminal.
Adjust the Chromium path for your installation.

```sh
mkdir -p .local
LUDEX_SMOKE_API=http://localhost:4000/api LUDEX_SMOKE_INVITE=LUDEX-LOCAL-BETA \
  node scripts/go-product-smoke.mts &&
PLAYWRIGHT_BASE_URL=http://localhost:3000 \
  PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium \
  LUDEX_GO_SMOKE_SESSION=.local/go-smoke-session.json pnpm exec playwright test
```

The smoke script creates two accounts and saves a private session for the
Go product test. Keep the ignored session file and Playwright traces local.
Repeated runs add accounts. Use a fresh disposable database when approaching
the local limit of 100 accounts.
