# Deploy Ludex on Render

This deploys the website and Go API under one HTTPS origin, with persistent Postgres and a scheduled import job. The root Dockerfile builds the Next.js static export with `NEXT_PUBLIC_API_URL=/api` and serves it from the Go process. Render supplies PORT. The image sets production mode and binds to 0.0.0.0. No persistent disk or separate Next.js server is required. The Android app and browser extension have their own release processes.

## 1. Prepare the source and accounts

1. Review and commit the workspace changes, including the root Dockerfile, .dockerignore, app, web, public assets, workspace packages, Go source and migrations through 006. Push your chosen branch to GitHub. Render builds the pushed commit. Keep filled environment files and keys out of Git.
2. In [Render](https://dashboard.render.com/), connect GitHub and authorize the Ludex repository. Budget for a paid web service (pre-deploy commands), managed Postgres with backups, and a cron job. Check [current pricing](https://render.com/pricing).
3. Choose one region. Pick a service name and use its actual HTTPS hostname in every step below. The examples use `https://YOUR-SERVICE.onrender.com`. If Render adds a suffix, correct the values after creation. A custom domain also works once DNS and TLS are ready.

## 2. Create the database

Choose **New → Postgres** in that region. Use a dedicated new database. Wait for availability. In **Connect**, copy the **Internal Database URL** and append `?sslmode=require` (use `&sslmode=require` if another query parameter is already present). Replace an existing sslmode value instead of duplicating it. Render's internal certificates are self-signed. The API rejects the default plaintext fallback. Use only the internal endpoint for this setting. Disable unneeded public database access and check recovery options before admitting users.

The quick setup below runs migrations using the dedicated database owner via DATABASE_URL. It gives the running service schema privileges. For stricter isolation, run migrations separately with an owner credential in a protected release job, grant a restricted runtime role access to the tables and sequences including read access on ludex_schema_migrations, and omit the web pre-deploy command. See [production notes](go-beta.md). Existing local users and journals are not copied by deployment.

## 3. Configure identity and catalog access

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), open the **Web application** client. Add the exact origin under **Authorized JavaScript origins** and `https://YOUR-SERVICE.onrender.com/api/auth/google/callback` under **Authorized redirect URIs**. Keep localhost entries for development if needed. Save. Under **Audience**, add your testers while the OAuth app is testing. Use the active web secret and disable unused old secrets after verifying the new one.
2. In [Twitch Developers](https://dev.twitch.tv/console/apps), open the **confidential** game database application, generate a new secret for the exposed credential, and update every deployment using it. Pair that secret with the same application's Client ID. IGDB uses server credentials. The public client is unnecessary.
3. Use the **TMDB API Read Access Token** from [TMDB](https://www.themoviedb.org/settings/api) without the Bearer prefix. An IMDb login or token cannot replace it. Review provider attribution and usage terms before public launch.
4. Generate two separate persistent keys with `openssl rand -hex 32` twice, then an invite with `openssl rand -hex 16`. Save them in a password manager. Keep token encryption keys stable across releases.

## 4. Deploy the web service

Choose **New → Web Service** and select the repository.

| Setting | Value |
| --- | --- |
| Branch | Your pushed branch, usually main |
| Root directory | Leave empty |
| Runtime | Docker |
| Dockerfile path | ./Dockerfile |
| Docker context | . |
| Docker command | Leave empty to use /ludex serve |
| Health check path | /api/health |
| Pre-deploy command | `/bin/sh -c 'LUDEX_ALLOW_MIGRATIONS=true /ludex migrate'` |
| Region | Same as Postgres |

In **Environment**, use [the environment template](render.env.example) and fill the values privately. Render does not inherit Codex settings. Do not set PORT, DIRECT_URL, LUDEX_ALLOW_MIGRATIONS or NEXT_PUBLIC secrets. The migration command opts in for that process only. Start with AI disabled. Only invite holders can create Google accounts. Production disables the local password flow. An empty invite closes new registration.

Choose **Deploy Web Service**. Confirm the pre-deploy step succeeds, then visit `/api/health` and check for HTTP 200. Update the three URL variables and Google's console together if the assigned host differs. Save and redeploy. If the health check fails, inspect the migration logs, database URL and the exact HTTPS origin and callback values. Do not enable development mode to bypass validation.

## 5. Process tracker imports

Create **New → Cron Job** from the same branch, Dockerfile, context and region. Use `*/5 * * * *` as the schedule and `/ludex work` as the Docker command. Give it the same DATABASE_URL and catalog credentials. Add the same token encryption key and Steam key if used. Leave out the web pre-deploy command and OAuth secrets. Each run processes up to 20 queued jobs and exits. Use **Trigger Run** after submitting a small test import, and confirm a worker pass in logs. Pending jobs can otherwise wait until the next scheduled run.

## 6. Enable Azure and verify

Use the optional fields in the template. Supply your exact Azure OpenAI v1 endpoint, API key, deployed chat and embedding names, and all three positive prices in USD per million tokens from your deployment billing terms. Change LUDEX_AI_ENABLED to true and redeploy. Check the in-app cloud preference and test one short title chat. If the app falls back, inspect deployment names, prices, budget limits and consent. No API key belongs in frontend code.

Verify the homepage, a hard refresh of /browse/, poster and trailer availability, regional listings, Google signup with the private invite, an 8.5 private log, reload, sign-out and sign-in, and a small import. Confirm the browser calls the same site's /api routes. Check rate limits under realistic traffic because the API currently counts TCP peers behind ingress. Before later schema changes take a database backup. A service rollback does not roll back Postgres.

References: [Render Docker](https://render.com/docs/docker), [Postgres connections](https://render.com/docs/postgresql-creating-connecting), [pre-deploy commands](https://render.com/docs/deploys#pre-deploy-command), [cron jobs](https://render.com/docs/cronjobs).
