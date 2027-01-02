// Render serves the catalog and web app from the same origin unless overridden.
export function webOrigin() {
  const configured =
    process.env.EXPO_PUBLIC_WEB_ORIGIN || process.env.EXPO_PUBLIC_API_URL;
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === "https:") return url.origin;
    } catch {
      // A malformed build setting must not prevent the app from launching.
    }
  }
  return "https://ludex-dk8g.onrender.com";
}

export function titleLink(id: string) {
  return webOrigin() + "/title/?id=" + encodeURIComponent(id);
}

export function resolveIncomingUrl(
  value: string,
  allowedOrigin = webOrigin(),
): {
  kind: "title" | "profile" | "activity" | "collection" | "plan";
  id: string;
} | null {
  try {
    const url = new URL(value);
    if (url.origin !== new URL(allowedOrigin).origin) return null;
    const match = url.pathname.match(
      /^\/(title|profile|activity|collection|plan)\/?$/,
    );
    if (!match) return null;
    const kind = match[1] as
      | "title"
      | "profile"
      | "activity"
      | "collection"
      | "plan";
    const key = kind === "profile" ? "u" : kind === "plan" ? "planId" : "id";
    const ids = url.searchParams.getAll(key);
    if (
      ids.length !== 1 ||
      !ids[0] ||
      ids[0].length > 200 ||
      !/^[a-zA-Z0-9_:-]+$/.test(ids[0])
    )
      return null;
    return { kind, id: ids[0] };
  } catch {
    return null;
  }
}
