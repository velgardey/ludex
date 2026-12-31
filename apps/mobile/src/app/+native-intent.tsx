import { resolveIncomingUrl } from "../links/resolve";
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}) {
  if (path.startsWith("ludex://")) {
    try {
      const parsed = new URL(path);
      const kind = parsed.hostname;
      if (kind === "plans") {
        const ids = parsed.searchParams.getAll("planId");
        if (ids.length === 1 && ids[0] && ids[0].length <= 200 && /^[a-zA-Z0-9_:-]+$/.test(ids[0]))
          return `/plans?planId=${encodeURIComponent(ids[0])}`;
      }
      const id = parsed.searchParams.get(kind === "profile" ? "u" : "id");
      if (["title", "profile", "activity", "collection"].includes(kind) && id)
        return `/${kind}?id=${encodeURIComponent(id)}`;
    } catch {
      return "/";
    }
  }
  const route = resolveIncomingUrl(path);
  if (route?.kind === "plan") return `/plans?planId=${encodeURIComponent(route.id)}`;
  if (route)
    return `/${route.kind}?id=${encodeURIComponent(route.id)}`;
  return "/";
}
