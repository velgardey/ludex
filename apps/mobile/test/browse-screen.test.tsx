import React from "react";
import { fireEvent, renderAsync, waitFor } from "@testing-library/react-native";
import { PaperProvider } from "react-native-paper";
import { router, useLocalSearchParams } from "expo-router";
import { useLudex } from "../src/state";
import Discover from "../src/app/(tabs)/discover";
import {
  browseRequest,
  initial,
  validate,
  visibleTitles,
} from "../src/features/browse";

jest.mock("../src/state", () => ({ useLudex: jest.fn() }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}));

const film = {
  media: "movie" as const,
  id: "film",
  title: "Moon",
  providerIds: {},
  rating: 8.4,
  year: 2009,
  genres: ["Drama"],
};

test("browse keeps controls compact and opens a filtered result or Luna", async () => {
  const browseCatalog = jest
    .fn()
    .mockResolvedValue({ hits: [film], hasMore: false });
  const searchCatalog = jest.fn().mockResolvedValue([film]);
  jest.mocked(useLudex).mockReturnValue({
    client: { browseCatalog, searchCatalog },
    settings: { lowData: true, region: "IN" },
    library: [],
    reducedMotion: true,
  } as unknown as ReturnType<typeof useLudex>);
  const screen = await renderAsync(
    <PaperProvider>
      <Discover />
    </PaperProvider>,
  );
  expect(await screen.findByLabelText("Open Moon, 2009")).toBeTruthy();
  expect(screen.queryByText("Show titles")).toBeNull();
  fireEvent.press(screen.getByText("Films"));
  await waitFor(() =>
    expect(browseCatalog).toHaveBeenCalledWith(
      expect.objectContaining({ media: "movie", region: "IN" }),
    ),
  );
  fireEvent.press(screen.getByLabelText("Filters and sorting"));
  fireEvent.press(screen.getByText("Drama"));
  fireEvent.press(screen.getByText("Show titles"));
  await waitFor(() =>
    expect(browseCatalog).toHaveBeenLastCalledWith(
      expect.objectContaining({ genre: [18] }),
    ),
  );
  fireEvent.press(screen.getByLabelText("Find people"));
  fireEvent.press(screen.getByLabelText("Browse titles"));
  fireEvent.press(await screen.findByLabelText("Open Moon, 2009"));
  expect(browseCatalog).toHaveBeenLastCalledWith(
    expect.objectContaining({ media: "movie", genre: [18] }),
  );
  expect(router.push).toHaveBeenCalledWith({
    pathname: "/title",
    params: { id: "film" },
  });
  fireEvent.press(
    screen.getByLabelText("Log by chat with Luna, your AI companion"),
  );
  expect(router.push).toHaveBeenCalledWith("/companion");
});
test("browse validates ranges and excludes unsupported credit filters", () => {
  expect(
    validate({ ...initial, yearFrom: "2020", yearTo: "1980" }),
  ).toBeTruthy();
  expect(validate({ ...initial, minRating: "10.5" })).toBeTruthy();
  const game = browseRequest(
    {
      ...initial,
      media: "game",
      roleQuery: { actor: "A", director: "B", creator: "C" },
    },
    "IN",
    2,
  );
  expect([game.actor, game.director, game.creator, game.region]).toEqual([
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
  expect(game.page).toBe(2);
});
test("mixed title results respect sorting, rating, genre and library filters", () => {
  const hits = [
    film,
    { ...film, id: "b", rating: 9 },
    { ...film, id: "c", rating: 7 },
    { ...film, id: "d", rating: 8 },
  ];
  const rows = visibleTitles(
    hits,
    {
      ...initial,
      minRating: "8",
      ownedExcluded: true,
      sort: "rating",
      genre: [18],
    },
    new Set(["d"]),
    new Set(),
  );
  expect(rows.map((t) => t.id)).toEqual(["b", "film"]);
  expect(
    visibleTitles(
      hits,
      { ...initial, excludeGenre: [18] },
      new Set(),
      new Set(),
    ),
  ).toHaveLength(0);
});

test("a genre link opens Browse with the correct format and genre", async () => {
  jest
    .mocked(useLocalSearchParams)
    .mockReturnValue({ media: "movie", genre: "Drama" });
  const browseCatalog = jest
    .fn()
    .mockResolvedValue({ hits: [film], hasMore: false });
  jest.mocked(useLudex).mockReturnValue({
    client: { browseCatalog },
    settings: { lowData: true, region: "IN" },
    library: [],
    reducedMotion: true,
  } as unknown as ReturnType<typeof useLudex>);
  const screen = await renderAsync(
    <PaperProvider>
      <Discover />
    </PaperProvider>,
  );
  expect(await screen.findByLabelText("Open Moon, 2009")).toBeTruthy();
  expect(screen.getByText("Drama")).toBeTruthy();
  expect(browseCatalog).toHaveBeenCalledWith(
    expect.objectContaining({ media: "movie", genre: [18], region: "IN" }),
  );
});
