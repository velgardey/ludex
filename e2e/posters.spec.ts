import { test, expect } from "@playwright/test";

test("poster lettering stays until artwork loads and survives an image error", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const titles = ["Interstellar", "Everything Everywhere All at Once", "A Portrait of the Artist as a Very Young Person in Winter"];
  await page.route("**/api/catalog/search**", route => route.fulfill({ json: [] }));
  await page.route("**/api/catalog/browse?**", route => route.fulfill({ json: {
    hits: titles.map((title, i) => ({
      title, id: String(i), media: "movie", providerIds: {},
      artwork: i === 2 ? undefined : "/test-poster-" + i,
    })), page: 1, hasMore: false,
  } }));
  let release!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/test-poster-0", async route => {
    await waiting;
    await route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="150"><rect width="100" height="150" fill="teal"/></svg>' });
  });
  await page.route("**/test-poster-1", route => route.abort());
  await page.goto("/browse/", { waitUntil: "domcontentloaded" });
  const art = page.locator("main .artwork");
  try {
    await expect(art.first().locator(".art-signature")).toHaveText(titles[0]);
    await page.evaluate(() => document.fonts.ready);
    await expect(art.first().locator("img")).toHaveCSS("opacity", "0");
    for (let i = 0; i < titles.length; i++) {
      const fallback = art.nth(i).locator(".art-fallback");
      await expect(fallback).toHaveCSS("opacity", "1");
      await expect(fallback.locator("svg")).toHaveCSS("animation-name", "none");
      expect(await fallback.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
    }
  } finally {
    release();
  }
  await expect(art.first().locator("img")).toHaveCSS("opacity", "1");
  await expect(art.first().locator(".art-fallback")).toHaveCSS("opacity", "0");
  await expect(art.nth(1).locator(".art-fallback")).toHaveCSS("opacity", "1");
});

test("poster tilt follows the pointer and respects reduced motion", async ({ page }) => {
  await page.route("**/api/catalog/search**", route => route.fulfill({ json: [] }));
  await page.route("**/api/catalog/browse?**", route => route.fulfill({ json: {
    hits: [{ id: "1", title: "Interstellar", media: "movie", providerIds: {} }],
    page: 1, hasMore: false,
  } }));
  await page.goto("/browse/");
  const cover = page.locator("[data-browse-cover]").first();
  await cover.hover({ position: { x: 20, y: 20 } });
  await expect(cover).not.toHaveCSS("transform", "none");
  const yaw = () => cover.evaluate(el => parseFloat(getComputedStyle(el).getPropertyValue("--yaw")));
  expect(await yaw()).toBeLessThan(0);
  await cover.hover({ position: { x: (await cover.boundingBox())!.width - 24, y: 30 } });
  expect(await yaw()).toBeGreaterThan(0);
  await page.mouse.move(1, 1);
  await expect(cover).toHaveCSS("transform", "none");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await cover.hover();
  await expect(cover).toHaveCSS("transform", "none");
  expect(await cover.evaluate(el => getComputedStyle(el, "::after").animationName)).toBe("none");
  await page.keyboard.press("Tab");
  await page.getByRole("button", { name: "Interstellar" }).focus();
  await expect(cover).toHaveCSS("outline-style", "solid");
});
