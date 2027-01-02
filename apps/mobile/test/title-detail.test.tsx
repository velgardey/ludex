import React from "react";
import { Share } from "react-native";
import { titleLink } from "../src/links/resolve";
import { fireEvent, fireEventAsync, renderAsync } from "@testing-library/react-native";
import { router } from "expo-router";
import { PaperProvider } from "react-native-paper";
import { emptyLibrary } from "@ludex/domain";
import Title from "../src/app/title";
import { useLudex } from "../src/state";

jest.mock("../src/state", () => ({ useLudex: jest.fn() }));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: "sea" }),
  router: { push: jest.fn() },
}));
jest.mock("../src/FriendRatings", () => ({ FriendRatings: () => null }));
jest.mock("../src/features/TitleChat", () => ({ TitleChat: () => null }));
jest.mock("../src/features/GameAchievements", () => ({ GameAchievements: () => null }));
jest.mock("expo-crypto", () => ({ randomUUID: () => "cmd" }));

const queue = jest.fn();
const film = {
  id: "sea",
  title: "North Sea",
  media: "movie",
  providerIds: {},
  genres: ["Drama"],
  watchProviders: { US: { stream: ["Cinema"] }, IN: { stream: ["Cinema India"] } },
  trailers: [{ url: "https://www.youtube.com/watch?v=abcdefghijk" }],
};

function setup(saved = false, guest = false) {
  jest.mocked(useLudex).mockReturnValue({
    session: guest ? null : { user: { id: "reader" } },
    reducedMotion: true,
    settings: { lowData: true, region: "IN" },
    client: {
      getTitle: jest.fn().mockResolvedValue(film),
      browseCatalog: jest.fn().mockResolvedValue({ hits: [] }),
    },
    library: saved ? [{ ...emptyLibrary(film.id), rating: 8.5, version: 3 }] : [],
    catalog: [film],
    pending: [],
    queue,
  } as unknown as ReturnType<typeof useLudex>);
  return renderAsync(
    <PaperProvider>
      <Title />
    </PaperProvider>,
  );
}

beforeEach(() => jest.clearAllMocks());

test("title opens on log, save, review, trailer and local streaming options", async () => {
  const screen = await setup();
  expect(screen.getByText("Play trailer")).toBeTruthy();
  expect(screen.getByLabelText("Streaming region, IN")).toBeTruthy();
  expect(screen.getByText(/Cinema India/)).toBeTruthy();
  expect(screen.queryByLabelText("Private library note")).toBeNull();
  fireEvent.press(screen.getByLabelText("Log film"));
  expect(router.push).toHaveBeenCalledWith({ pathname: "/log", params: { id: "sea" } });
  fireEvent.press(screen.getByLabelText("Write a review"));
  expect(router.push).toHaveBeenCalledWith({ pathname: "/review", params: { id: "sea" } });
  await fireEventAsync.press(screen.getByLabelText("Save for later"));
  expect(queue).toHaveBeenCalledWith("library", {
    titleId: "sea",
    commandId: "cmd",
    baseVersion: 0,
    patch: { state: "planned" },
  });
});

test("saved title shows personal rating and updates the existing entry", async () => {
  const screen = await setup(true);
  expect(screen.getByText(/Your rating ★ 8.5/)).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Edit library"));
  expect(screen.getByLabelText("Private library note")).toBeTruthy();
  await fireEventAsync.press(screen.getByText("Watching"));
  expect(queue).toHaveBeenCalledWith(
    "library",
    expect.objectContaining({
      baseVersion: 3,
      patch: { state: "active" },
    }),
  );
});

test("guest save starts authentication without queuing an edit", async () => {
  const screen = await setup(false, true);
  await fireEventAsync.press(screen.getByLabelText("Save for later"));
  expect(router.push).toHaveBeenCalledWith("/auth");
  expect(queue).not.toHaveBeenCalled();
});

test("a genre preview links into the regional catalog even if no related titles load", async () => {
  const screen = await setup();
  await fireEventAsync.press(screen.getByText("Drama"));
  expect(jest.mocked(useLudex).mock.results[0].value.client.browseCatalog).toHaveBeenCalledWith({
    media: "movie",
    genre: [18],
    region: "IN",
  });
  fireEvent.press(screen.getByText("Browse all Drama"));
  expect(router.push).toHaveBeenCalledWith({
    pathname: "/(tabs)/discover",
    params: { media: "movie", genre: "Drama" },
  });
});

test("sharing sends only the title and web link, even from a rated library entry", async () => {
  const share = jest.spyOn(Share, "share").mockResolvedValue({ action: Share.sharedAction });
  try {
    const screen = await setup(true);
    await fireEventAsync.press(screen.getByText("Share title"));
    expect(share).toHaveBeenCalledWith({ message: "North Sea\n" + titleLink("sea") });
  } finally {
    share.mockRestore();
  }
});
