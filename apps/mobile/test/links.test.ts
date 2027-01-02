import { resolveIncomingUrl, titleLink, webOrigin } from "../src/links/resolve";
import { redirectSystemPath } from "../src/app/+native-intent";
it("resolves actual companion query URLs without treating an ID as permission", () => {
  expect(
    resolveIncomingUrl(
      "https://ludex.example/title/?id=film",
      "https://ludex.example",
    ),
  ).toEqual({ kind: "title", id: "film" });
  expect(
    resolveIncomingUrl(
      "https://ludex.example/profile/?u=alice",
      "https://ludex.example",
    ),
  ).toEqual({ kind: "profile", id: "alice" });
});
it("rejects an untrusted origin, duplicate IDs and unknown paths", () => {
  expect(
    resolveIncomingUrl(
      "https://evil.example/title/?id=film",
      "https://ludex.example",
    ),
  ).toBeNull();
  expect(
    resolveIncomingUrl(
      "https://ludex.example/title/?id=film&id=private",
      "https://ludex.example",
    ),
  ).toBeNull();
  expect(
    resolveIncomingUrl(
      "https://ludex.example/admin/?id=film",
      "https://ludex.example",
    ),
  ).toBeNull();
});

it("resolves web plan links by planId", () => {
  expect(
    resolveIncomingUrl(
      "https://ludex.example/plan/?planId=plan_123",
      "https://ludex.example",
    ),
  ).toEqual({ kind: "plan", id: "plan_123" });
  expect(
    resolveIncomingUrl(
      "https://ludex.example/plan?planId=one&planId=two",
      "https://ludex.example",
    ),
  ).toBeNull();
});

it("redirects shared plan links into the mobile plans route", () => {
  expect(
    redirectSystemPath({
      path: "ludex://plans?planId=plan_123",
      initial: true,
    }),
  ).toBe("/plans?planId=plan_123");
  expect(
    redirectSystemPath({
      path: webOrigin() + "/plan/?planId=plan_123",
      initial: true,
    }),
  ).toBe("/plans?planId=plan_123");
});

it("shared links round trip through the configured web host and preserve catalog IDs", () => {
  const link = titleLink("tmdb:movie:12");
  expect(link).toMatch(/^https:\/\/[^/]+\/title\/\?id=tmdb%3Amovie%3A12$/);
  expect(redirectSystemPath({ path: link, initial: true })).toBe(
    "/title?id=tmdb%3Amovie%3A12",
  );
});
