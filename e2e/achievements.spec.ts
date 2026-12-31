import { expect, test } from "@playwright/test";

test("game achievements persist privately and separately from a playthrough", async ({ page, request }) => {
  const api = "http://localhost:4000/api";
  const signup = await request.post(api + "/auth/signup", {
    data: {
      email: `unlocks-${crypto.randomUUID()}@example.test`,
      password: crypto.randomUUID(),
      displayName: "Achievement Tester",
      inviteCode: "LUDEX-LOCAL-BETA",
    },
  });
  expect(signup.ok()).toBeTruthy();
  const session = await signup.json();
  const headers = { Authorization: `Bearer ${session.token}` };
  try {
    await page.addInitScript(value => localStorage.setItem("ludex-session", JSON.stringify(value)), session);
    await page.goto("/title/?id=b460f5f2-7c36-4ef9-94df-6314b6500005");
    const panel = page.getByRole("region", { name: "Game achievements" });
    await panel.getByLabel("Achievement name").fill("Escape: First try");
    await panel.getByRole("button", { name: "Add achievement" }).click();
    await expect(panel.getByText("1 earned")).toBeVisible();
    await panel.getByLabel("Achievement name").fill("Escape: First try");
    await panel.getByRole("button", { name: "Add achievement" }).click();
    await expect(panel.getByRole("alert")).toContainText("Already recorded");
    await panel.getByRole("combobox", { name: "Mode" }).selectOption("hardcore");
    await panel.getByRole("button", { name: "Add achievement" }).click();
    await expect(panel.getByText("2 earned")).toBeVisible();
    await panel.getByRole("button", { name: "Undo achievement" }).click();
    await expect(panel.getByText("1 earned")).toBeVisible();
    await page.reload();
    await expect(panel.getByText("1 earned")).toBeVisible();
    await expect(panel.getByText("Escape: First try")).toBeHidden();
    await panel.getByText("View earned achievements").click();
    await expect(panel.getByText("Escape: First try")).toBeVisible();
    const library = await (await request.get(api + "/library", { headers })).json();
    expect(library[0]).toMatchObject({
      runs: [], achievementIds: ["manual:Escape: First try:casual"],
    });
    const feed = await (await request.get(api + "/feed?limit=20&filter=following", { headers })).json();
    expect(feed.items).toHaveLength(0);
  } finally {
    await request.post(api + "/account/delete", { headers, data: {} });
  }
});
