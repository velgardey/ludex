export function planInviteUrl(origin: string, planId: string) {
  const url = new URL("/plan/", origin);
  url.searchParams.set("planId", planId);
  return url.toString();
}
