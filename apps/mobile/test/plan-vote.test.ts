import { createConnectionsClient } from "../../../packages/client/src/connections.ts";

it("records and clears a plan title vote", async () => {
  const request = jest.fn(async () => ({ titleId: "game-1" }));
  const api = createConnectionsClient({ request } as never);

  await api.votePlan("plan-1", "game-1");
  await api.votePlan("plan-1", "");

  expect(request).toHaveBeenNthCalledWith(1, "/plans/plan-1/vote", { titleId: "game-1" });
  expect(request).toHaveBeenNthCalledWith(2, "/plans/plan-1/vote", { titleId: "" });
});
