import React from "react";
import { render, renderAsync, fireEventAsync } from "@testing-library/react-native";
import { PaperProvider } from "react-native-paper";
import { router } from "expo-router";
import { useLudex } from "../src/state";
import Feed from "../src/app/(tabs)/feed";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../src/state", () => ({ useLudex: jest.fn() }));
jest.mock("../src/features/feed/SessionSpread", () => ({
  SessionSpread: () => {
    const { Text } = require("react-native");
    return <Text>Private activity</Text>;
  },
}));
jest.mock("../src/ui", () => {
  const { View } = require("react-native");
  return {
    Page: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    Empty: () => null,
    styles: jest.requireActual("../src/ui").styles,
    MediaFilters: jest.requireActual("../src/ui").MediaFilters,
    MotionPressable: jest.requireActual("../src/ui").MotionPressable,
    JournalBar: () => null,
  };
});

test("sample feed does not keep its onboarding action after preview loads", () => {
  jest.mocked(useLudex).mockReturnValue({
    session: null,
    preview: { feed: { items: [] }, users: [] },
    feed: { items: [] },
    error: null,
    newFeed: false,
    acceptFeed: jest.fn(),
    refresh: jest.fn(),
    loadPreview: jest.fn(),
    setNotice: jest.fn(),
  } as unknown as ReturnType<typeof useLudex>);

  const screen = render(
    <PaperProvider>
      <Feed />
    </PaperProvider>,
  );

  expect(screen.queryByText("Explore the sample feed")).toBeNull();
});

test("a guest cannot render stale private activity or accept a pending feed", () => {
  const stale = { items: [{ id: "private" }] };
  jest.mocked(useLudex).mockReturnValue({
    session: null,
    preview: null,
    feed: stale,
    newFeed: stale,
  } as unknown as ReturnType<typeof useLudex>);
  const screen = render(
    <PaperProvider>
      <Feed />
    </PaperProvider>,
  );
  expect(screen.queryByText("Show new activity")).toBeNull();
  expect(screen.queryByText("Private activity")).toBeNull();
});

test("switches social feeds, opens people search and clears the format in place", async () => {
  const selectFeed = jest.fn();
  jest.mocked(useLudex).mockReturnValue({
    session: { user: { id: "reader" } },
    reducedMotion: true,
    feed: { items: [{ id: "1", title: { media: "movie" } }] },
    feedFilter: "following",
    selectFeed,
  } as unknown as ReturnType<typeof useLudex>);
  const screen = await renderAsync(
    <PaperProvider>
      <Feed />
    </PaperProvider>,
  );
  await fireEventAsync.press(screen.getByText("Friends"));
  expect(selectFeed).toHaveBeenCalledWith("friends");
  await fireEventAsync.press(screen.getByLabelText("Find people to follow"));
  expect(router.push).toHaveBeenCalledWith({ pathname: "/discover", params: { people: "1" } });
  await fireEventAsync.press(screen.getByLabelText(/Filter feed/));
  await fireEventAsync.press(screen.getByText("Games"));
  expect(screen.queryByText("Private activity")).toBeNull();
  await fireEventAsync.press(screen.getByText("Games only"));
  expect(screen.getByText("Private activity")).toBeTruthy();
});
