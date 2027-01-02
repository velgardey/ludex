import React from "react";
import { render, renderAsync, fireEvent, fireEventAsync } from "@testing-library/react-native";
import * as Reanimated from "react-native-reanimated";
import { useLudex } from "../src/state";
import { SessionSpread } from "../src/features/feed/SessionSpread";
import { MotionPressable, Heading, MediaFilters } from "../src/ui";

jest.mock("../src/state", () => ({
  useLudex: jest.fn(),
}));

const useLudexMock = jest.mocked(useLudex);
afterEach(() => jest.restoreAllMocks());

test("enabling reduced motion resets an active press without animating release", () => {
  const value = { current: 1 };
  const sharedValue = {
    get: () => value.current,
    set: (next: number) => {
      value.current = next;
    },
  } as unknown as Reanimated.SharedValue<unknown>;
  jest.spyOn(Reanimated, "useSharedValue").mockReturnValue(sharedValue);
  const cancelAnimation = jest.spyOn(Reanimated, "cancelAnimation");
  const withTiming = jest.spyOn(Reanimated, "withTiming");
  const withSpring = jest.spyOn(Reanimated, "withSpring");
  useLudexMock.mockReturnValue({ reducedMotion: false } as ReturnType<
    typeof useLudex
  >);

  const screen = render(<MotionPressable testID="target">Save</MotionPressable>);
  fireEvent(screen.getByTestId("target"), "pressIn");
  expect(value.current).toBe(0.975);

  useLudexMock.mockReturnValue({ reducedMotion: true } as ReturnType<
    typeof useLudex
  >);
  screen.rerender(<MotionPressable testID="target">Save</MotionPressable>);
  expect(cancelAnimation.mock.calls[0]?.[0]).toBe(sharedValue);
  expect(value.current).toBe(1);

  fireEvent(screen.getByTestId("target"), "pressOut");
  expect(withTiming).toHaveBeenCalledTimes(1);
  expect(withSpring).not.toHaveBeenCalled();
  expect(value.current).toBe(1);
});

test("filters expose the active choice and send media keys", () => {
  useLudexMock.mockReturnValue({ reducedMotion: true } as ReturnType<typeof useLudex>);
  const onChange = jest.fn();
  const screen = render(<MediaFilters value="show" onChange={onChange} />);
  expect(screen.getByRole("button", { selected: true })).toHaveTextContent("TV");
  fireEvent.press(screen.getByRole("button", { name: "Films", selected: false }));
  expect(onChange).toHaveBeenCalledWith("movie");
});

test("shared headings are available for screen reader navigation", () => {
  const screen = render(<Heading title="Your journal" />);
  expect(screen.getByRole("header", { name: "Your journal" })).toBeTruthy();
});

test("feed buttons announce visible progress and omit concealed notes", async () => {
  const updateActivity = jest.fn();
  const updated = { id: "activity", likedByViewer: false, reactionCount: 1 };
  const client = {
    react: jest.fn().mockResolvedValue(undefined),
    readActivity: jest.fn().mockResolvedValue(updated),
  };
  useLudexMock.mockReturnValue({
    client, updateActivity, session: { user: { id: "user" } },
    reducedMotion: true,
    settings: { lowData: true },
  } as unknown as ReturnType<typeof useLudex>);
  const screen = await renderAsync(
    <SessionSpread
      activity={{
        id: "activity",
        authorId: "author",
        author: { id: "author", displayName: "Bea", roles: ["user"] },
        titleId: "movie",
        title: { id: "movie", title: "Sunset", media: "movie", providerIds: {} },
        caption: "Finished watching",
        rating: 8,
        detailHidden: true,
        note: "Secret ending",
        occurredAt: { precision: "unknown" },
        publishedAt: "2025-08-15T12:00:00Z",
        audience: { kind: "friends" },
        spoiler: { kind: "hidden", titleId: "movie" },
        kind: "review",
        likedByViewer: true,
        reactionCount: 2,
        replyCount: 3,
      }}
    />,
  );
  expect(screen.getByRole("button", { name: /Bea.*rated 8 out of 10/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: /Sunset, movie, friends. Finished watching/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Unlike Sunset, 2 likes" })).toBeTruthy();
  expect(screen.queryByLabelText(/Secret ending/)).toBeNull();
  expect(screen.queryByText(/Secret ending/)).toBeNull();
  expect(screen.getAllByText("Sunset")).toHaveLength(1);
  await fireEventAsync.press(screen.getByLabelText("Unlike Sunset, 2 likes"));
  expect(client.react).toHaveBeenCalledWith("activity", false);
  expect(updateActivity).toHaveBeenCalledWith(updated);
});
