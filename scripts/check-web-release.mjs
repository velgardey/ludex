// Next inlines public variables during export. Require an explicit deploy target.
const raw = process.env.NEXT_PUBLIC_API_URL;
const url = raw && URL.canParse(raw) ? new URL(raw) : null;
if (
  !url ||
  url.protocol !== "https:" ||
  raw !== url.origin + "/api" ||
  /(^|\.)localhost\.?$|^127\.|^0\.0\.0\.0$|^\[::1\]$/i.test(url.hostname)
) {
  throw new Error(
    "Set NEXT_PUBLIC_API_URL to the deployed HTTPS API ending in /api before exporting.",
  );
}
