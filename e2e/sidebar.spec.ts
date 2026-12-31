import { expect, test } from "@playwright/test";

test("sidebar stays in view, collapses and remembers its state", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/library/");
  const sidebar = page.getByRole("complementary", { name: "Journal controls" });
  const toggle = page.locator(".sidebar-toggle");
  const main = page.locator(".main-shell");
  for (const width of [761, 1024, 1550, 1700, 1799, 1920]) {
    await page.setViewportSize({ width, height: 620 });
    const box = (await sidebar.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect((await main.boundingBox())!.x).toBeCloseTo(box.x + box.width, 0);
    expect(await sidebar.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  const before = (await main.boundingBox())!.width;
  await toggle.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect((await main.boundingBox())!.width).toBeGreaterThan(before);
  await page.reload();
  await expect(toggle).toHaveAccessibleName("Expand sidebar");
  await sidebar.getByRole("button", { name: "Browse", exact: true }).click();
  await expect(page).toHaveURL(/\/browse\/?/);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(toggle).toBeHidden();
  await expect(sidebar).toBeHidden();
  await expect(page.locator(".mobile-nav")).toBeVisible();
});
