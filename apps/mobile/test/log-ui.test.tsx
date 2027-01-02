import React from "react";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import { PaperProvider } from "react-native-paper";
import { LogForm } from "../src/features/log/LogForm";
jest.mock("../src/state", () => ({
  useLudex: () => ({ settings: { lowData: true }, reducedMotion: true }),
}));
// Paper defers placeholder updates. Keep those timers scoped to each test.
beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

const title = {
  id: "film",
  title: "Film",
  media: "movie" as const,
  providerIds: {},
};
it("shows private sharing and submits an unrated quick movie log only once", async () => {
  const saves: unknown[] = [];
  const screen = render(
    <PaperProvider>
      <LogForm
        title={title}
        onSave={async (c) => {
          saves.push(c);
        }}
      />
    </PaperProvider>,
  );
  expect(screen.getByText("Private journal")).toBeTruthy();
  fireEvent.press(screen.getByText("Save log"));
  fireEvent.press(screen.getByText("Save log"));
  await waitFor(() => expect(saves).toHaveLength(1));
  expect(saves[0]).toMatchObject({
    audience: { kind: "private" },
    change: { kind: "movie-viewed" },
  });
});
it("invalid rating remains in the form and reports a readable error", async () => {
  const screen = render(
    <PaperProvider>
      <LogForm
        title={title}
        onSave={async () => {
          throw new Error("must not send");
        }}
      />
    </PaperProvider>,
  );
  fireEvent.changeText(screen.getByLabelText("Rating (optional, 0.5–10)"), "11");
  fireEvent.press(screen.getByText("Save log"));
  await waitFor(() => expect(screen.getByText("Rate from 0.5 to 10 in half points.")).toBeTruthy());
});

it("jumps to a season, excludes unreleased episodes and saves the exact choice", async () => {
  const save = jest.fn().mockResolvedValue(undefined);
  const episodes = [3, 1, 2].map((season) => ({
    id: String(season),
    season,
    order: season,
    number: 1,
    releasedAt: season === 3 ? "2999-01-01" : "2020-01-01",
  }));
  const screen = render(
    <PaperProvider>
      <LogForm title={{ ...title, media: "show", episodes }} onSave={save} />
    </PaperProvider>,
  );
  expect(screen.queryByText("Season 3")).toBeNull();
  fireEvent.press(screen.getByText("Season 2"));
  expect(screen.getByText("S2 E1")).toBeTruthy();
  expect(screen.getByText("Next · S1 E1")).toBeTruthy();
  fireEvent.press(screen.getByText("Save log"));
  await waitFor(() => expect(save).toHaveBeenCalled());
  expect(save.mock.calls[0][0].change).toMatchObject({ kind: "episode-watched", episodeId: "2" });
});
