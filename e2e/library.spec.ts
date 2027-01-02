import { expect, test } from "@playwright/test";

test("library learns from a completion, filters unrated work and remembers the view", async ({
  page,
  request,
}) => {
  const api = "http://localhost:4000/api";
  const signup = await request.post(api + "/auth/signup", {
    data: {
      email: `library-${crypto.randomUUID()}@example.test`,
      password: crypto.randomUUID(),
      displayName: "Library Tester",
    },
  });
  expect(signup.ok()).toBeTruthy();
  const session = await signup.json();
  const headers = { Authorization: `Bearer ${session.token}` };
  try {
    const catalog: { title: string; id: string }[] = await (
      await request.get(api + "/catalog/search")
    ).json();
    const titleId = (name: string) => catalog.find((t) => t.title === name)!.id;
    for (const name of ["Hades", "Everything Everywhere All at Once"]) {
      const saved = await request.post(api + "/library/edit", {
        headers,
        data: {
          commandId: crypto.randomUUID(),
          titleId: titleId(name),
          baseVersion: 0,
          patch: { state: "planned" },
        },
      });
      expect((await saved.json()).status).toBe("accepted");
    }
    await page.addInitScript(
      (s) => localStorage.setItem("ludex-session", JSON.stringify(s)),
      session,
    );
    const socialRequests: string[] = [];
    page.on("request", r => {
      if (new URL(r.url()).pathname === "/api/social/status") socialRequests.push(r.url());
    });
    await page.goto("/library/");
    await expect(
      page.getByRole("heading", { name: "From your backlog" }),
    ).toBeVisible();
    await page.getByRole("button", { name: /Tonight’s picks/ }).click();
    await expect(page.locator("#library-picks")).toBeFocused();
    await page.getByRole("button", { name: /Back to titles/ }).click();
    await expect(page.locator("#library-titles")).toBeFocused();
    await page.getByRole("button", { name: "Log something" }).click();
    await expect(page.getByRole("button", { name: "Log with Luna" })).toBeVisible();
    await page
      .getByRole("searchbox", { name: "Find a title to log" })
      .fill("Dune");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /Dune: Part Two/ })
      .click();
    await page.getByRole("button", { name: "Save to journal" }).click();
    const picks = page.getByRole("region", { name: "Next up for you" });
    await expect(picks.getByRole("button").first()).toContainText(
      "Everything Everywhere All at Once",
    );
    await page.getByLabel("Progress", { exact: true }).selectOption("unrated");
    await expect(page.locator(".library-work")).toHaveCount(1);
    await expect(page.locator(".library-work")).toContainText("Dune: Part Two");
    await page.getByLabel("Rate Dune: Part Two").selectOption("9");
    await expect(page.locator(".library-work")).toHaveCount(0);
    await page.getByRole("button", { name: "List view" }).click();
    await page.reload();
    await expect(page.locator(".library-works.list .library-work")).toHaveCount(
      3,
    );
    await expect(page.getByLabel("Rate Dune: Part Two")).toHaveValue("9");
    expect(socialRequests).toEqual([]);
    await page.setViewportSize({ width: 320, height: 760 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  } finally {
    await request.post(api + "/account/delete", { headers, data: {} });
  }
});

test("logging a series resolves episodes missing from the search summary", async ({
  page,
  request,
}) => {
  const api = "http://localhost:4000/api";
  const signup = await request.post(api + "/auth/signup", {
    data: {
      email: `series-${crypto.randomUUID()}@example.test`,
      password: crypto.randomUUID(),
      displayName: "Series Tester",
    },
  });
  expect(signup.ok()).toBeTruthy();
  const session = await signup.json();
  const headers = { Authorization: `Bearer ${session.token}` };
  try {
    await page.addInitScript(
      (s) => localStorage.setItem("ludex-session", JSON.stringify(s)),
      session,
    );
    await page.route("**/api/catalog/search?*", async (route) => {
      const response = await route.fetch();
      const titles = await response.json();
      await route.fulfill({
        json: titles.map((t: object) => ({ ...t, episodes: [] })),
      });
    });
    await page.goto("/library/");
    await expect(
      page.getByRole("button", { name: "Your profile" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Log something" }).click();
    await page
      .getByRole("searchbox", { name: "Find a title to log" })
      .fill("Severance");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /Severance/ })
      .click();
    await expect(
      page
        .getByRole("combobox", { name: "Episode", exact: true })
        .locator("option"),
    ).toHaveCount(9);
    await page.getByRole("button", { name: "Save to journal" }).click();
    await expect(page.locator(".library-work")).toContainText("Severance");
    await page.locator(".library-work").getByRole("button", { name: "Log progress" }).click();
    const episode = page.getByRole("combobox", { name: "Episode", exact: true });
    await expect(episode.locator("option:checked")).toContainText("E2");
    await page.getByLabel("Continue a run").selectOption("new");
    await expect(episode.locator("option:checked")).toContainText("E1");
  } finally {
    await request.post(api + "/account/delete", { headers, data: {} });
  }
});

test("backdated game sessions and movie rewatches survive reload without sending companion drafts", async ({ page, request }) => {
  const api = "http://localhost:4000/api";
  const signup = await request.post(api + "/auth/signup", {
    data: {
      email: `history-${crypto.randomUUID()}@example.test`,
      password: crypto.randomUUID(),
      displayName: "History Tester",
    },
  });
  expect(signup.ok()).toBeTruthy();
  const session = await signup.json();
  const headers = { Authorization: `Bearer ${session.token}` };
  try {
    await page.addInitScript(
      (s) => localStorage.setItem("ludex-session", JSON.stringify(s)),
      session,
    );
    const sent: string[] = [];
    page.on("request", r => {
      if (r.url().endsWith("/assistant/messages")) sent.push(r.url());
    });
    await page.goto("/library/");
    await expect(page.getByRole("button", { name: "Your profile" })).toBeVisible();
    async function log(title: string, minutes?: number, complete = false) {
      await page.getByRole("button", { name: "Log something" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("searchbox").fill(title);
      await dialog.getByRole("button", { name: new RegExp(title) }).first().click();
      await dialog.getByLabel("Journal date").fill("2024-10-11");
      if (minutes) await dialog.getByLabel("Session length").fill(String(minutes));
      if (complete) await dialog.getByLabel("Story completed").check();
      await dialog.getByRole("button", { name: "Save to journal" }).click();
      await expect(dialog).toHaveCount(0);
    }
    await log("Hades", 43);
    await page.getByRole("button", { name: "Open Hades" }).click();
    await page.getByRole("button", { name: "Where did I leave off?" }).click();
    await expect(page.locator("#companion-prompt")).toHaveValue("Where did I leave off with Hades?");
    await page.keyboard.press("Escape");
    expect(sent).toEqual([]);
    await log("Hades", 35, true);
    await log("Dune: Part Two");
    await log("Dune: Part Two");
    await page.reload();
    await expect(page.getByText("1h 18m played")).toBeVisible();
    await expect(page.getByText("Watched 2 times")).toBeVisible();
  } finally {
    await request.post(api + "/account/delete", { headers, data: {} });
  }
});
