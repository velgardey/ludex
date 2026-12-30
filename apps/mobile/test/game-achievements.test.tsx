import React from "react";
import { fireEvent, fireEventAsync, renderAsync } from "@testing-library/react-native";
import { PaperProvider } from "react-native-paper";
import { emptyLibrary } from "@ludex/domain";
import { GameAchievements } from "../src/features/GameAchievements";
import { useLudex } from "../src/state";

jest.mock("../src/state", () => ({ useLudex: jest.fn() }));

const game = { id: "test", media: "game" as const, title: "Example", providerIds: {} };
const queue = jest.fn();
function account(user: string | null, waiting = false) {
  jest.mocked(useLudex).mockReturnValue({
    session: user ? { user: { id: user } } : null,
    ready: true,
    queue,
    library: [{ ...emptyLibrary(game.id), version: 4, achievementIds: ["manual:Explorer:casual"] }],
    pending: waiting ? [{ payload: { titleId: game.id }, status: "pending" }] : [],
  } as unknown as ReturnType<typeof useLudex>);
}
const panel = () => <PaperProvider><GameAchievements title={game} /></PaperProvider>;

beforeEach(() => jest.clearAllMocks());

test("names stay collapsed, duplicate modes are blocked and new unlocks enter the private outbox", async () => {
  account("owner");
  const ui = await renderAsync(panel());
  expect(ui.queryByText("Explorer")).toBeNull();
  fireEvent.press(ui.getByText("View earned achievements"));
  expect(ui.getByText("Explorer")).toBeTruthy();
  fireEvent.changeText(ui.getByLabelText("Achievement name"), "Explorer");
  await fireEventAsync.press(ui.getByText("Add achievement"));
  expect(ui.getByText("Already recorded in this mode.")).toBeTruthy();
  expect(queue).not.toHaveBeenCalled();
  fireEvent(ui.getByLabelText("Hardcore mode"), "valueChange", true);
  await fireEventAsync.press(ui.getByText("Add achievement"));
  expect(queue).toHaveBeenCalledWith("progress", expect.objectContaining({
    baseVersion: 4, titleId: "test", audience: { kind: "private" },
    change: { kind: "achievement", titleId: "test", providerGameId: "manual", achievementId: "Explorer", mode: "hardcore" },
  }));
});

test("guest and account switches hide private drafts, pending games do not queue conflicting commands", async () => {
  account(null);
  const ui = await renderAsync(panel());
  expect(ui.queryByText("Achievements")).toBeNull();
  account("one", true);
  await ui.rerenderAsync(panel());
  fireEvent.changeText(ui.getByLabelText("Achievement name"), "My private unlock");
  fireEvent.press(ui.getByText("Waiting for game sync"));
  expect(queue).not.toHaveBeenCalled();
  account("two");
  await ui.rerenderAsync(panel());
  expect(ui.queryByDisplayValue("My private unlock")).toBeNull();
});
