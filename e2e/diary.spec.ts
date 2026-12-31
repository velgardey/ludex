import { expect, test } from "@playwright/test";

test("private Dune Part Two viewing appears under its diary date and filters", async ({ page, request }) => {
  const api = "http://localhost:4000/api";
  const signup = await request.post(api + "/auth/signup", {
    data: {
      email: `diary-${crypto.randomUUID()}@example.test`,
      password: crypto.randomUUID(),
      displayName: "Diary Tester",
      inviteCode: "LUDEX-LOCAL-BETA",
    },
  });
  expect(signup.ok()).toBeTruthy();
  const session = await signup.json();
  const headers = { Authorization: `Bearer ${session.token}` };
  try {
    await page.addInitScript(value => localStorage.setItem("ludex-session", JSON.stringify(value)), session);
    await page.goto("/library/");
    await expect(page.getByRole("button", { name: "Your profile" })).toBeVisible();
    await page.getByRole("button", { name: "Log something" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("searchbox", { name: "Find a title to log" }).fill("Dune");
    await dialog.getByRole("button", { name: /Dune: Part Two/ }).first().click();
    await expect(dialog.getByRole("radio", { name: "Only me", exact: true })).toBeChecked();
    await dialog.getByLabel("Journal date").fill("2025-03-07");
    const rating = dialog.getByRole("slider", { name: "Rating" });
    await rating.press("End");
    await rating.press("ArrowLeft");
    await rating.press("ArrowLeft");
    await rating.press("ArrowLeft");
    await expect(rating).toHaveValue("8.5");
    await dialog.getByRole("button", { name: "Save to journal", exact: true }).click();
    await expect(dialog).toHaveCount(0);

    const catalog: { id: string; title: string }[] = await (await request.get(api + "/catalog/search")).json();
    const duneId = catalog.find((title) => title.title === "Dune: Part Two")!.id;
    const library = await (await request.get(api + "/library", { headers })).json();
    expect(library.find((item: { titleId: string }) => item.titleId === duneId)).toMatchObject({
      rating: 8.5,
      runs: [expect.objectContaining({ movieViewed: true })],
    });
    const feed = await (await request.get(api + "/feed?limit=20&filter=following", { headers })).json();
    expect(feed.items).toHaveLength(0);

    const diary = page.locator("details").filter({ hasText: "My diary" }).first();
    await diary.locator("summary").click();
    await expect(diary.locator('[aria-live="polite"]').filter({ hasText: "entries" })).toBeVisible();
    await diary.getByLabel("Diary year").selectOption("2025");
    await diary.getByLabel("Diary month").selectOption("3");
    await diary.getByLabel("Diary format").selectOption("movie");
    const entry = diary.getByRole("button", { name: /Dune: Part Two/ });
    await expect(entry).toContainText("2025-03-07");
    await expect(entry).toContainText("8.5/10");
    await entry.click();
    await expect(page.getByRole("dialog").getByRole("heading", { name: "Dune: Part Two" })).toBeVisible();
  } finally {
    await request.post(api + "/account/delete", { headers, data: {} });
  }
});
