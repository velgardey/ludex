#!/bin/sh
set -eu

: "${DIRECT_URL:?Set the direct Neon connection string}"
: "${DATABASE_URL:?Set the pooled Neon connection string}"
: "${RENDER_EXTERNAL_URL:?Render must supply the external URL}"

LUDEX_WEB_ORIGIN=${LUDEX_WEB_ORIGIN:-$RENDER_EXTERNAL_URL}
export LUDEX_WEB_ORIGIN=${LUDEX_WEB_ORIGIN%/}
export LUDEX_CORS_ORIGINS="${LUDEX_CORS_ORIGINS:-$LUDEX_WEB_ORIGIN}"
export GOOGLE_REDIRECT_URI="${GOOGLE_REDIRECT_URI:-$LUDEX_WEB_ORIGIN/api/auth/google/callback}"

LUDEX_ALLOW_MIGRATIONS=true /ludex migrate
unset DIRECT_URL LUDEX_ALLOW_MIGRATIONS
exec /ludex serve
