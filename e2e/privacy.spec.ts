import { test, expect } from "@playwright/test";
const api = "http://localhost:4000/api";
test("private movie log remains off feed and receipt undo persists", async ({
  browser,
  request,
}) => {
  const r = await request.post(`${api}/auth/signup`, {
    data: {
      email: `privacy-${Date.now()}@example.test`,
      password: "Testing-Journal-2026",
      displayName: "Ellis",
      inviteCode: "LUDEX-LOCAL-BETA",
    },
  });
  expect(r.ok()).toBeTruthy();
  const s = await r.json();
  const c = await browser.newContext();
  await c.addInitScript(
    (session) => localStorage.setItem("ludex-session", JSON.stringify(session)),
    s,
  );
  const page = await c.newPage();
  try {
    const catalog = await request.get(`${api}/catalog/search`);
    const movies: {media: string; id: string}[] = await catalog.json();
    const film = movies.find(title => title.media === "movie")!;
    await page.goto(`/title/?id=${encodeURIComponent(film.id)}`);
    await page.getByRole("button", { name: "Log film", exact: true }).click();
    await expect(
      page.getByRole("radio", { name: "Only me", exact: true }),
    ).toBeChecked();
    const rating = page.getByRole("slider", { name: "Rating" });
    await expect(rating).toHaveAttribute("aria-valuetext", "Unrated");
    await rating.press("End");
    await rating.press("ArrowLeft");
    await expect(rating).toHaveValue("9.5");
    await page
      .getByRole("button", { name: "Save to journal", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Undo log", exact: true }),
    ).toBeVisible();
    let list = await request.get(`${api}/library`, {
      headers: { Authorization: `Bearer ${s.token}` },
    });
    const entry = (await list.json())[0];
    expect(entry.runs[0].movieViewed).toBe(true);
    expect(entry.rating).toBe(9.5);
    await page.getByRole("button", { name: "Undo log", exact: true }).click();
    await expect(page.getByText("Log undone", { exact: true })).toBeVisible();
    list = await request.get(`${api}/library`, {
      headers: { Authorization: `Bearer ${s.token}` },
    });
    expect((await list.json())[0].runs).toHaveLength(0);
    const feed = await request.get(`${api}/feed?limit=20&filter=following`, {
      headers: { Authorization: `Bearer ${s.token}` },
    });
    expect((await feed.json()).items).toHaveLength(0);
  } finally {
    await c.close();
    await request.post(`${api}/account/delete`, {
      headers: { Authorization: `Bearer ${s.token}` },
      data: {},
    });
  }
});
test("mobile layout and reduced motion preserve usable feed navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /^A life in stories\s*\.$/ }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(page.getByRole("navigation", { name: "Mobile navigation" })).toHaveText("");
  await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("button", { name: "Showcase", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Your showcase", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("browser export downloads authenticated owner journal", async ({
  browser,
  request,
}) => {
  const api = "http://localhost:4000/api";
  const r = await request.post(`${api}/auth/signup`, {
    data: {
      email: `export-${Date.now()}@example.test`,
      password: "Testing-Journal-2026",
      displayName: "Quinn",
      inviteCode: "LUDEX-LOCAL-BETA",
    },
  });
  const s = await r.json();
  const c = await browser.newContext({ acceptDownloads: true });
  await c.addInitScript(
    (session) => localStorage.setItem("ludex-session", JSON.stringify(session)),
    s,
  );
  try {
    const page = await c.newPage();
    await page.goto("/settings/");
    const region = page.getByLabel("Home region");
    await region.selectOption("GB");
    for (const width of [320, 390, 1024]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(region).toHaveValue("GB");
      expect(await region.evaluate(el => {
        const field = el.getBoundingClientRect();
        const parent = el.closest("section")!.getBoundingClientRect();
        return field.left >= parent.left && field.right <= Math.min(parent.right, innerWidth) + 1;
      })).toBe(true);
    }
    const download = page.waitForEvent("download", { timeout: 5000 });
    await page
      .getByRole("button", { name: "Export my journal", exact: true })
      .click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("ludex-journal.json");
  } finally {
    await c.close();
    await request.post(`${api}/account/delete`, {
      headers: { Authorization: `Bearer ${s.token}` },
      data: {},
    });
  }
});
