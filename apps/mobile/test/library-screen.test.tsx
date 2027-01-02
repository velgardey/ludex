import React from "react";
import { fireEvent, renderAsync } from "@testing-library/react-native";
import { PaperProvider } from "react-native-paper";
import { router } from "expo-router";
import { emptyLibrary } from "@ludex/domain";
import Library from "../src/app/(tabs)/library";
import { useLudex } from "../src/state";

jest.mock("../src/state", () => ({ useLudex: jest.fn() }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../src/ui", () => ({
  ...jest.requireActual("../src/ui"),
  Page: ({ children }: { children: React.ReactNode }) => children,
}));

// Keep the native list's deferred row measurement inside each test.
beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

function setup(rated: boolean) {
  jest.mocked(useLudex).mockReturnValue({
    session: { user: { id: "reader" } },
    settings: { lowData: true },
    reducedMotion: true,
    pending: [],
    catalog: ["Past", "Puzzle", "Mystery", "Archived"].map((id) => ({
      id,
      title: id,
      media: id === "Puzzle" ? "game" : "movie",
      genres: [id === "Puzzle" ? "Strategy" : "Drama"],
    })),
    library: [
      emptyLibrary("Puzzle"),
      emptyLibrary("Mystery"),
      { ...emptyLibrary("Archived"), archived: true },
      ...(rated ? [{ ...emptyLibrary("Past"), rating: 10 }] : []),
    ],
  } as unknown as ReturnType<typeof useLudex>);
  return renderAsync(
    <PaperProvider>
      <Library />
    </PaperProvider>,
  );
}

test("ranks planned titles with reasons, opens details and respects media filters", async () => {
  const screen = await setup(true);
  fireEvent.press(screen.getByText("Picks"));
  expect(screen.getByRole("header", { name: "Next up for you" })).toBeTruthy();
  const [first] = screen.getAllByRole("button", { name: /^Open / });
  expect(first.props.accessibilityLabel).toContain("Open Mystery, movie. Drama");
  fireEvent.press(first);
  expect(router.push).toHaveBeenCalledWith({ pathname: "/title", params: { id: "Mystery" } });
  fireEvent.press(screen.getByLabelText("Library filters"));
  fireEvent.press(screen.getByText("Games"));
  fireEvent.press(screen.getByText("Picks"));
  expect(screen.queryByLabelText(/^Open Mystery/)).toBeNull();
  expect(screen.getByLabelText(/^Open Puzzle, game. In your backlog/)).toBeTruthy();
});

test("cold start, backlog visibility and empty search recovery", async () => {
  const screen = await setup(false);
  fireEvent.press(screen.getByLabelText("Watchlist"));
  fireEvent.press(screen.getByText("Picks"));
  expect(screen.queryByText("Archived")).toBeNull();
  expect(screen.getByText("From your backlog")).toBeTruthy();
  fireEvent.changeText(screen.getByPlaceholderText("Search your journal"), "nothing");
  expect(screen.queryByText("From your backlog")).toBeNull();
  fireEvent.press(screen.getByText("Search all titles"));
  expect(router.push).toHaveBeenCalledWith({ pathname: "/discover", params: { q: "nothing", media: "all" } });
  fireEvent.press(screen.getByText("Clear filters"));
  fireEvent.press(screen.getByText("Picks"));
  expect(screen.getByText("From your backlog")).toBeTruthy();
});

test("library opens directly on titles, offers one-tap logging and can switch to list", async () => {
  const screen = await setup(true);
  expect(screen.queryByText("Next up for you")).toBeNull();
  fireEvent.press(screen.getByLabelText("Log Mystery"));
  expect(router.push).toHaveBeenCalledWith({ pathname: "/log", params: { id: "Mystery" } });
  fireEvent.press(screen.getByLabelText("Show list"));
  expect(screen.getByLabelText("Show covers")).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Log Puzzle"));
  expect(router.push).toHaveBeenLastCalledWith({ pathname: "/log", params: { id: "Puzzle" } });
  fireEvent.press(screen.getByText("Archive"));
  expect(screen.queryByLabelText("Log Archived")).toBeNull();
  expect(screen.queryByLabelText(/^Open Mystery/)).toBeNull();
  expect(screen.getByLabelText(/^Open Archived/)).toBeTruthy();
});
