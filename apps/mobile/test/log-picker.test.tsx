import React from "react";
import { fireEvent, renderAsync, waitFor } from "@testing-library/react-native";
import { PaperProvider } from "react-native-paper";
import { router } from "expo-router";
import Log from "../src/app/log";
import { useLudex } from "../src/state";

jest.mock("../src/state", () => ({ useLudex: jest.fn() }));
jest.mock("expo-router", () => ({
  router: { replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

test("a new show can be found, hydrated, rated and logged without opening title details", async () => {
  const show = { id: "show", title: "Show", media: "show", providerIds: {} };
  const client = {
    searchCatalog: jest.fn().mockResolvedValue([show]),
    getTitle: jest.fn().mockResolvedValue({
      ...show,
      episodes: [{ id: "s1e1", order: 1, releasedAt: "2020-01-01" }],
    }),
  };
  const queue = jest.fn().mockResolvedValue(undefined);
  const store = {
    draft: jest.fn().mockResolvedValue(null),
    saveDraft: jest.fn().mockResolvedValue(undefined),
    removeDraft: jest.fn().mockResolvedValue(undefined),
  };
  jest.mocked(useLudex).mockReturnValue({
    catalog: [],
    library: [],
    store,
    client,
    queue,
    reducedMotion: true,
    session: { user: { id: "author" } },
    settings: { lowData: true, region: "IN" },
  } as unknown as ReturnType<typeof useLudex>);
  const screen = await renderAsync(
    <PaperProvider>
      <Log />
    </PaperProvider>,
  );
  fireEvent.press(screen.getByLabelText("Log by chatting with Luna"));
  expect(router.replace).toHaveBeenCalledWith("/companion");
  fireEvent.changeText(screen.getByPlaceholderText("Find a film, show or game"), "Show");
  fireEvent.press(await screen.findByLabelText(/^Log Show/, {}, { timeout: 4000 }));
  expect(client.searchCatalog).toHaveBeenCalledWith({ text: "Show", region: "IN" });
  await screen.findByText("Episode 1");
  expect(client.getTitle).toHaveBeenCalledWith("show");
  fireEvent(screen.getByLabelText("Rating, half points"), "accessibilityAction", {
    nativeEvent: { actionName: "increment" },
  });
  fireEvent.press(screen.getByText("Friends"));
  fireEvent.press(screen.getByText("Save log"));
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(queue).toHaveBeenCalledWith(
    "progress",
    expect.objectContaining({
      rating: 0.5,
      audience: { kind: "friends" },
      change: expect.objectContaining({ kind: "episode-watched", episodeId: "s1e1" }),
    }),
  );
  expect(store.removeDraft).toHaveBeenCalledWith("log:show");
});
