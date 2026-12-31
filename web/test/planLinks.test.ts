import { expect, test } from "vitest";
import { planInviteUrl } from "../planLinks";

test("plan invites open the exact shared plan", () => {
  expect(planInviteUrl("https://ludex.example", "plan 123")).toBe(
    "https://ludex.example/plan/?planId=plan+123",
  );
});
