# Deploy Ludex on Render with Neon Postgres

This deploys the website and Go API under one HTTPS origin, with persistent Neon Postgres and an optional scheduled import job. The root Dockerfile builds the Next.js static export with `NEXT_PUBLIC_API_URL=/api` and serves it from the Go process. Render supplies PORT. The image sets production mode and binds to 0.0.0.0. No persistent disk or separate Next.js server is required. The Android app and browser extension have their own release processes.

## Quick setup with the Blueprint

If an existing service reports `Filename too long`, sync the Blueprint after updating the image. Check **Settings → Docker Command**. The value must be `/start-render`. Replace any old inline shell command and deploy the latest commit.

1. Create a Neon project and get the two connection strings in [step 2](#2-create-the-neon-database). Use the same branch and database for both strings.
2. In Render, select **New → Blueprint**. Select the repository and the `main` branch. Leave the Blueprint path as `render.yaml`.
3. Enter the values below when Render asks for them. Run `openssl rand -hex 32` twice to generate the two keys. Save them for later releases.

   | Field | Value |
   | --- | --- |
   | `DATABASE_URL` | Pooled Neon connection string |
   | `DIRECT_URL` | Direct Neon connection string |
   | `GOOGLE_WEB_CLIENT_ID` | Google OAuth web client ID |
   | `GOOGLE_WEB_CLIENT_SECRET` | Secret for that Google web client |
   | `LUDEX_CURSOR_SIGNING_KEY` | First 64-character hex key |
   | `LUDEX_TOKEN_ENCRYPTION_KEY` | Second 64-character hex key |
   | `TMDB_READ_ACCESS_TOKEN` | TMDB API Read Access Token |
   | `TWITCH_CLIENT_ID` | Confidential Twitch app client ID |
   | `TWITCH_CLIENT_SECRET` | Active secret for that Twitch app |
   | `OMDB_API_KEY` | OMDb key for external scores |
   | `STEAM_WEB_API_KEY` | Steam key for library imports |
   | `GOOGLE_ANDROID_CLIENT_ID` | Android OAuth client ID for native token verification |
   | `LUDEX_MODERATOR_EMAILS` | Comma-separated emails of trusted moderators |
   | `LUDEX_AZURE_OPENAI_ENDPOINT` | Your Azure resource base URL ending in `/openai/v1` |
   | `LUDEX_AZURE_OPENAI_API_KEY` | Secret for that resource |

4. Select **Deploy Blueprint**. Render creates one free Docker web service. On startup, Ludex applies migrations through the direct Neon connection. The API then starts with the pooled connection. The service starts again on each wake from idle. The migration command skips migrations it has already applied.
5. Open the service and copy its HTTPS address. In Google Auth Platform, add that address to **Authorized JavaScript origins**. Add the same address followed by `/api/auth/google/callback` to **Authorized redirect URIs**. If the OAuth app is in testing, add your account as a test user. [Google Auth Platform](https://console.cloud.google.com/auth/clients)
6. In Render, open **Environment** and copy the generated `LUDEX_LOCAL_INVITE`. Check `/api/health`, sign in with Google through **Join Ludex**, and save one journal entry. Reload and check that the entry is still in your library.

The Blueprint gets the web origin, allowed origin and Google callback from Render's assigned address. If you use a custom domain, set `LUDEX_WEB_ORIGIN` to that origin, and register its Google callback. Set `LUDEX_CORS_ORIGINS` and `GOOGLE_REDIRECT_URI` if you want explicit values. Use **Environment** to update credentials after the first Blueprint sync. The default Render region is Oregon. To choose another region, set the service's `region` in the Blueprint before you create it. [Render Blueprint reference](https://render.com/docs/blueprint-spec)

The free setup keeps the migration credential in Render's service settings. The startup command removes it from the environment of the API process after migrations finish. Use the manual migration method below if you keep the migration credential on a separate machine. Azure is enabled in this Blueprint. Cloud features require a configured resource and user consent. The embedded worker handles imports while the service is awake. See step 5 if you need an independent schedule.

## Install the Android app

After the website passes the checks above, follow [Build a phone APK](android-render.md).

## Manual setup

## 1. Prepare the source and accounts

1. Review and commit the workspace changes, including the root Dockerfile, .dockerignore, app, web, public assets, workspace packages, Go source and migrations through 007. Push your chosen branch to GitHub. Render builds the pushed commit. Keep filled environment files and keys out of Git.
2. In [Render](https://dashboard.render.com/), connect GitHub and authorize the Ludex repository. Use a paid web service for automatic pre-deploy migrations, or run migrations separately on the free tier. A Render cron job has its own pricing. Check [current pricing](https://render.com/pricing).
3. Choose a Render region close to your Neon region. Pick a service name and use its actual HTTPS hostname in every step below. The examples use `https://YOUR-SERVICE.onrender.com`. If Render adds a suffix, correct the values after creation. A custom domain also works once DNS and TLS are ready.

## 2. Create the Neon database

1. In the [Neon Console](https://console.neon.tech/), create a project for Ludex. Select the intended production branch and use a dedicated database. Neon can create `neondb` and its owner for you. Copy the exact database and role names that Neon displays.
2. From **Connect**, enable **Connection pooling** and copy the URI for `DATABASE_URL`. The hostname contains `-pooler`. Turn off **Connection pooling** and copy the direct URI for `DIRECT_URL`. Both must target the same branch and database. Keep both URLs private.
3. Use `sslmode=verify-full` in both URIs so Ludex's Go client verifies the server certificate and hostname. The pgx version in this repo does not support Neon's `channel_binding=require` URI option. Remove that option if Neon adds it. Preserve the username, encoded password, hostname and database exactly. [Neon connection security](https://neon.com/docs/connect/connect-securely)
4. Use the direct URI for all schema migrations. Ludex holds a session-level advisory lock for the migration run. Neon's transaction pooler cannot keep that lock tied to a single PostgreSQL session. [Neon connection pooling](https://neon.com/docs/connect/connection-pooling)

A fresh Neon database starts with empty journals. If you have source data to preserve, plan a separate backup and restore before sending traffic to Neon.

For the first setup, both URLs can use the dedicated database owner. To restrict runtime permissions later, use an owner credential for migrations and a separate app role with the necessary table and sequence privileges, including read access to `ludex_schema_migrations`. See [production database notes](go-beta.md).

## 3. Configure identity and catalog access

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), open the **Web application** client. Add the exact origin under **Authorized JavaScript origins** and `https://YOUR-SERVICE.onrender.com/api/auth/google/callback` under **Authorized redirect URIs**. Keep localhost entries for development if needed. Save. Under **Audience**, add your testers while the OAuth app is testing. Use the active web secret and disable unused old secrets after verifying the new one.
2. In [Twitch Developers](https://dev.twitch.tv/console/apps), open the **confidential** game database application, generate a new secret for the exposed credential, and update every deployment using it. Pair that secret with the same application's Client ID. IGDB uses server credentials. The public client is unnecessary.
3. Use the **TMDB API Read Access Token** from [TMDB](https://www.themoviedb.org/settings/api) without the Bearer prefix. An IMDb login or token cannot replace it. Review provider attribution and usage terms before public launch.

   For extra ratings, add `OMDB_API_KEY` to the Render web service under **Environment**. Use an active [OMDb key](https://www.omdbapi.com/apikey.aspx). Save and deploy. Open a film to check the scores. OMDb does not supply every score for every title.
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
| Pre-deploy command on paid plans | `/bin/sh -c 'LUDEX_ALLOW_MIGRATIONS=true /ludex migrate'` |
| Region | Closest available region to your Neon project |

In **Environment**, use [the environment template](render.env.example) and fill the values privately. Render does not inherit Codex settings. Set `DATABASE_URL` to the pooled URL. Set `DIRECT_URL` on the web service if using the pre-deploy command. Render supplies `PORT`. Keep migration opt-in scoped to the command and keep server credentials out of public environment variables. The migration command opts in for that process only. Use the Azure settings in step 6. Only invite holders can create Google accounts. Production disables the local password flow. An empty invite closes new registration.

### Free Render tier or separately managed migrations

Run this from the same Git revision you plan to deploy. Start from the repository root and run it in Bash. The credential prompt keeps the URI out of shell history.

```bash
(
  read -rs -p "Neon direct URI with sslmode=verify-full: " DIRECT_URL
  printf '\n'
  export DIRECT_URL LUDEX_ENV=production LUDEX_ALLOW_MIGRATIONS=true
  cd apps/backend
  go run ./cmd/ludex migrate
)
```

Run this again before any deployment that includes new migrations. Omit the pre-deploy command in Render and keep the direct credential in your migration environment.

### Verify the first boot

Choose **Deploy Web Service**. Confirm migrations have completed, then visit `/api/health` and check for HTTP 200. Update the three URL variables and Google's console together if the assigned host differs. Save and redeploy. If the health check fails, inspect the migration logs, database URL and the exact HTTPS origin and callback values. Do not enable development mode to bypass validation.

## 5. Process tracker imports

The Blueprint sets `LUDEX_EMBEDDED_WORKER=true`. On an existing service, add this variable and redeploy. The web process checks for pending jobs at startup and when a journal import is queued. It checks for retries every two minutes while awake. These checks use the database. A sleeping web service resumes pending work when it wakes. A queued job is not proof of a successful import. Confirm the accepted and unresolved row counts.

For scheduled work independent of web traffic, set `LUDEX_EMBEDDED_WORKER=false`. Create **New → Cron Job** from the same branch, Dockerfile, context and region. Use `*/5 * * * *` as the schedule and `/ludex work` as the Docker command. Give it the same DATABASE_URL and catalog credentials. Add the same token encryption key and Steam key if used. Leave out the web pre-deploy command and OAuth secrets. Each run processes up to 20 queued jobs and exits. Use **Trigger Run** after submitting a small test import, and confirm a worker pass in logs. Pending jobs can otherwise wait until the next scheduled run.

## 6. Verify Azure and costs

The Blueprint enables AI. On an **existing service**, add any missing private fields from the table in step 3 under **Environment**. Render only prompts for `sync: false` fields during initial creation. Check the [Blueprint documentation](https://render.com/docs/blueprint-spec). Confirm that both deployment names match your Foundry resource. A missing key or endpoint leaves cloud responses unavailable. To disable paid requests, set `LUDEX_AI_ENABLED` to `"false"` in the Blueprint.

The defaults match [Microsoft Azure OpenAI pricing](https://azure.microsoft.com/en-us/pricing/details/azure-openai/) for East US Data Zone, standard processing. The account billing agreement, region and deployment type determine actual charges. Update the Blueprint rates if they differ.

| Model | USD per million input tokens | USD per million output tokens |
| --- | ---: | ---: |
| GPT-6 Luna, short context | 0.11 | 0.55 |
| text-embedding-3-large | 0.143 | — |

Azure lists embeddings per 1,000 tokens. Multiply that price by 1,000 for Ludex. A request with 4,000 uncached input tokens and 600 output tokens costs about $0.00077 at these rates, before embeddings. These values support the app's budget estimates. Configure Azure billing alerts separately.

Sign in, enable cloud consent, and ask a question on a title. Check the server logs for `azureConfigured=true` and confirm the app returns a cloud response. The health endpoint alone cannot confirm Azure access.

Verify the homepage, a hard refresh of /browse/, poster and trailer availability, regional listings, Google signup with the private invite, an 8.5 private log, reload, sign-out and sign-in, and a small import. Confirm the browser calls the same site's /api routes. Check rate limits under realistic traffic because the API currently counts TCP peers behind ingress. Before later schema changes take a database backup. A service rollback does not roll back Postgres.

[Render Docker](https://render.com/docs/docker) · [Pre-deploy commands](https://render.com/docs/deploys#pre-deploy-command) · [Cron jobs](https://render.com/docs/cronjobs) · [Neon connection setup](https://neon.com/docs/connect/connect-from-any-app)
