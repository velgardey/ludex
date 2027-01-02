import { expect, test } from "@playwright/test";

test("browse filters by format, retries pagination and drops overlapping titles", async ({ page }) => {
  let failOnce = true;
  await page.route("**/api/catalog/search**", route => route.fulfill({ json: [] }));
  await page.route("**/api/catalog/browse?**", route => {
    const params = new URL(route.request().url()).searchParams;
    const media = params.get("media");
    const number = Number(params.get("page"));
    const name = [media, params.get("genre"), params.get("platform"), params.get("sort")].filter(Boolean).join("-");
    const first = { id: "1", media, title: name, providerIds: {} };
    if (number === 2 && failOnce) {
      failOnce = false;
      return route.fulfill({ status: 503, json: {} });
    }
    const hits = number === 1 ? [first] : [first, { ...first, id: "2", title: "Second" }];
    return route.fulfill({ json: { hits, page: number, hasMore: number === 1 } });
  });
  await page.goto("/browse/");
  const browser = page.getByRole("main");
  await browser.getByRole("combobox", { name: "Genre" }).selectOption("28");
  await expect(browser.getByText("movie-28", { exact: true }).last()).toBeVisible();
  await browser.getByRole("button", { name: "Games" }).click();
  await browser.getByRole("button", { name: "Filters", exact: true }).click();
  await browser.getByRole("combobox", { name: "Platform" }).selectOption("6");
  await browser.getByLabel("Sort by").selectOption("newest");
  await expect(browser.getByRole("button", { name: "game-6-newest" })).toHaveCount(1);
  await browser.getByRole("button", { name: "Load more" }).click();
  await browser.getByRole("button", { name: "Try again" }).click();
  await expect(browser.getByRole("button", { name: "Second" })).toBeVisible();
  await expect(browser.getByRole("button", { name: "game-6-newest" })).toHaveCount(1);
  await page.setViewportSize({ width: 320, height: 760 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await browser.getByRole("button", { name: "Series" }).click();
  await expect(browser.getByRole("button", { name: "show-newest" })).toBeVisible();
});

test("combine credits with series filters, continue sparse pages and clear filters", async ({ page }) => {
  const requests: URLSearchParams[] = [];
  await page.route("**/api/catalog/search**", route => route.fulfill({ json: [] }));
  await page.route("**/api/catalog/browse?**", route => {
    const params = new URL(route.request().url()).searchParams;
    requests.push(params);
    const number = Number(params.get("page"));
    const hits = number === 1 ? [] : [{ id: "show", media: "show", title: "Second page", providerIds: {} }];
    return route.fulfill({ json: { hits, page: number, hasMore: number === 1 } });
  });
  await page.goto("/browse/");
  const main = page.getByRole("main");
  await main.getByRole("button", { name: "Series" }).click();
  await main.getByRole("button", { name: "Drama" }).click();
  await main.getByRole("button", { name: "Comedy" }).click();
  await main.getByRole("button", { name: "Filters", exact: true }).click();
  await main.getByRole("combobox", { name: "Network" }).selectOption("49");
  await main.getByRole("combobox", { name: "Status" }).selectOption("finished");
  await main.getByLabel("Actor", { exact: true }).fill("  First Person  ");
  await main.getByLabel("Creator", { exact: true }).fill("Second Person");
  await main.getByLabel("Maximum minutes").fill("50");
  await main.getByRole("button", { name: "Apply" }).click();
  await expect.poll(() => Object.fromEntries(requests.at(-1)!)).toEqual({
    media: "show", genre: "18,35", page: "1", network: "49",
    status: "finished", actor: "First Person", creator: "Second Person", runtimeMax: "50",
  });
  await main.getByRole("button", { name: "Load more" }).click();
  await expect(main.getByRole("button", { name: "Second page" })).toBeVisible();
  await main.getByRole("button", { name: /Remove Actor/ }).click();
  await expect(main.getByLabel("Actor", { exact: true })).toHaveValue("");
  await main.getByRole("button", { name: "Reset filters" }).click();
  await expect.poll(() => Object.fromEntries(requests.at(-1)!)).toEqual({ media: "show", page: "1" });
});

test("title search keeps the current format and restores filtered results on Escape", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.route("**/api/catalog/search**", route => {
    const params = new URL(route.request().url()).searchParams;
    const match = params.get("text") === "Sea" && params.get("media") === "show";
    return route.fulfill({ json: match ? [{id:"s", media:"show", title:"North Sea", providerIds:{}}] : [] });
  });
  await page.route("**/api/catalog/browse?**", route => {
    const params = new URL(route.request().url()).searchParams;
    const hits = params.get("genre") === "18" ? [{id:"d", media:"show", title:"Drama pick", providerIds:{}}] : [];
    return route.fulfill({ json: {hits, page:1, hasMore:false} });
  });
  await page.goto("/browse/");
  const main = page.getByRole("main");
  await main.getByRole("button", {name:"Series"}).click();
  await main.getByRole("button", {name:"Drama", exact:true}).click();
  const pick = main.getByRole("button", {name:"Drama pick"});
  await expect(pick).toBeVisible();
  const input = main.getByRole("textbox", {name:"Find a title"});
  await input.fill("Sea");
  await expect(main.getByRole("button", {name:"North Sea"})).toBeVisible();
  await expect(pick).toBeHidden();
  await input.press("Escape");
  await expect(pick).toBeVisible();
  await expect(main.getByRole("button", {name:"Drama", exact:true})).toHaveAttribute("aria-pressed", "true");
});
