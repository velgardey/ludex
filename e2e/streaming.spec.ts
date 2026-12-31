import { expect, test } from "@playwright/test";

test("regional streaming updates persist, acknowledge and unsubscribe", async ({
  page,
  request,
}) => {
  const api = "http://localhost:4000/api";
  const signup = await request.post(api + "/auth/signup", {
    data: {
      email: `stream-${crypto.randomUUID()}@example.test`,
      password: "Testing-Journal-2026",
      displayName: "Streaming Tester",
      inviteCode: "LUDEX-LOCAL-BETA",
    },
  });
  expect(signup.ok()).toBeTruthy();
  const session = await signup.json();
  const id = "tmdb:movie:123";
  try {
    await page.addInitScript(
      (s) => localStorage.setItem("ludex-session", JSON.stringify(s)),
      session,
    );
    let stream = ["Mubi"];
    await page.route("**/catalog/title?*", (route) =>
      route.fulfill({
        json: {
          id,
          title: "Screen Test",
          media: "movie",
          providerIds: { tmdb: "123" },
          watchProviders: { US: { url: "https://example.com", stream } },
        },
      }),
    );
    await page.goto("/title/?id=" + encodeURIComponent(id));
    await page.getByRole("button", { name: "Track streaming · US" }).click();
    await expect(
      page.getByRole("button", { name: "Stop tracking · US" }),
    ).toBeVisible();
    await page.evaluate((owner) => {
      const key = "ludex-streaming:" + owner;
      const rows = JSON.parse(localStorage.getItem(key)!);
      rows[0].checked = 0;
      localStorage.setItem(key, JSON.stringify(rows));
    }, session.user.id);
    stream = ["Mubi", "Max"];
    await page.goto("/library/");
    await page.getByText("Streaming updates · 1 new").click();
    await expect(page.getByText("New on Max")).toBeVisible();
    await page
      .getByRole("button", { name: "Screen Test · US", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByText("Streaming updates · 0 new")).toBeVisible();
    await page
      .getByRole("button", { name: "Stop tracking Screen Test in US" })
      .click();
    await expect(page.getByText(/Streaming updates/)).toHaveCount(0);
  } finally {
    await request.post(api + "/account/delete", {
      headers: { Authorization: "Bearer " + session.token },
      data: {},
    });
  }
});
