import { expect, test } from "@playwright/test";

test("a film opens into a spoiler-safe detail view with regional listings and clickable credits", async ({page}) => {
  await page.setViewportSize({width:320,height:700});
  await page.emulateMedia({ reducedMotion:"reduce" });
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  const film = { id:"tmdb:movie:42", media:"movie", title:"North Sea", providerIds:{tmdb:"42"} };
  await page.route("**/api/catalog/search**", route=>route.fulfill({json:[]}));
  await page.route("**/api/catalog/browse?**", route=>route.fulfill({json:{hits:[film],page:1,hasMore:false}}));
  await page.route("**/api/catalog/title?**", route=>route.fulfill({json:{
    ...film, genres:["Drama"], directors:["River Reed"], releaseDate:"2024-01-05", runtimeMinutes:108,
    trailers:[{name:"Trailer",url:"https://www.youtube.com/watch?v=abcdefghijk"}],
    cast:[{name:"Lena Green",character:"Lea"}],
    reviews:[{author:"Riley",text:"The final shot."}],
    watchProviders:{
      US:{stream:["US cinema"],url:"https://www.themoviedb.org/movie/42/watch"},
      IN:{rent:["IN cinema"],url:"https://www.themoviedb.org/movie/42/watch"},
    },
  }}));
  await page.route("**/*youtube-nocookie.com/**",route=>route.fulfill({body:"Trailer"}));
  await page.goto("/browse/");
  await page.getByRole("button",{name:"North Sea"}).click();
  const panel = page.getByRole("dialog");
  await expect(panel.getByText(/5 January 2024/)).toBeVisible();
  await expect(panel.getByText("US cinema")).toBeVisible();
  await panel.getByRole("button", {name:"Copy link"}).click();
  const link = new URL(await panel.getByLabel("Title link").inputValue());
  expect(link.pathname).toBe("/title/");
  expect([...link.searchParams]).toEqual([["id", film.id]]);
  const region = panel.getByLabel("Streaming region");
  if (await region.evaluate(el => getComputedStyle(el).appearance === "base-select")) {
    await region.click();
    await expect.poll(() => region.evaluate(el => el.matches(":open"))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(panel).toBeVisible();
    await expect.poll(() => region.evaluate(el => el.matches(":open"))).toBe(false);
  }
  await region.selectOption("IN");
  await expect(panel.getByText("IN cinema")).toBeVisible();
  await expect(panel.getByText("The final shot.")).toBeHidden();
  await panel.getByText("Riley").click();
  await expect(panel.getByText("The final shot.")).toBeVisible();
  await expect(panel.locator("iframe")).toHaveCount(0);
  await panel.getByRole("button",{name:"Play trailer"}).click();
  await expect(panel.locator("iframe")).toHaveAttribute("src",/youtube-nocookie\.com\/embed\/abcdefghijk/);
  expect(await panel.evaluate(d=>d.scrollWidth<=d.clientWidth)).toBe(true);
  await panel.getByRole("button",{name:"Drama"}).click();
  await expect(page.getByRole("button",{name:"Drama",exact:true})).toHaveAttribute("aria-pressed","true");
  await page.getByRole("button",{name:"North Sea"}).click();
  await panel.getByRole("button",{name:"Browse Lena Green titles"}).click();
  await expect(page.getByText(/Actor · Lena Green/)).toBeVisible();
});
