import { expect, test } from "@playwright/test";

for (const localEnabled of [false, true]) {
  test(`Google sign-in and registration with local access ${localEnabled}`, async ({ page }) => {
    await page.route("**/api/auth/config", route => route.fulfill({
      json: { googleEnabled: true, localEnabled },
    }));
    await page.route("**/api/catalog/search**", route => route.fulfill({ json: [] }));
    await page.route("**/api/auth/google/start", route => route.fulfill({ status: 204 }));
    await page.goto("/browse/");
    await page.getByRole("button", { name: "Join Ludex" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Sign in", exact: true }).click();
    const submit = async (name: string) => {
      const request = page.waitForRequest("**/api/auth/google/start");
      await dialog.getByRole("button", { name, exact: true }).click();
      const sent = await request;
      expect(sent.method()).toBe("POST");
      return new URLSearchParams(sent.postData() ?? "");
    };
    expect((await submit("Sign in with Google")).has("inviteCode")).toBe(false);
    await dialog.getByRole("button", { name: "Sign up", exact: true }).click();
    await expect(dialog.getByLabel("Invite code")).toHaveCount(0);
    expect((await submit("Sign up with Google")).has("inviteCode")).toBe(false);
    await expect(dialog.getByLabel("Email")).toHaveCount(localEnabled ? 1 : 0);
  });
}
