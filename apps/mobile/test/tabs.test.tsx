import React from "react";
import { fireEvent, renderAsync } from "@testing-library/react-native";
import { router } from "expo-router";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { JournalDock } from "../src/JournalDock";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../src/state", () => ({ useLudex: () => ({ reducedMotion: true }) }));

test("icon-only dock highlights the active screen and opens logging without changing tabs", async () => {
  const navigate = jest.fn();
  const emit = jest.fn(() => ({ defaultPrevented: false }));
  const props = {
    state: {
      index: 1,
      routes: ["feed", "library", "discover", "me"].map((name) => ({ name, key: name })),
    },
    navigation: { navigate, emit },
    insets: { left: 0, right: 0, top: 24, bottom: 12 },
  } as unknown as BottomTabBarProps;
  const screen = await renderAsync(<JournalDock {...props} />);
  expect(screen.getAllByRole("tab").map((tab) => tab.props.accessibilityLabel)).toEqual([
    "Feed",
    "Library",
    "Browse",
    "Profile",
  ]);
  expect(screen.queryByText("Library")).toBeNull();
  fireEvent.press(screen.getByRole("tab", { selected: true, name: "Library" }));
  fireEvent.press(screen.getByLabelText("Log a film, show or game"));
  expect(router.push).toHaveBeenCalledWith("/log");
  expect(navigate).not.toHaveBeenCalled();
  fireEvent.press(screen.getByLabelText("Browse"));
  expect(navigate).toHaveBeenCalledWith("discover");
  emit.mockReturnValueOnce({ defaultPrevented: true });
  fireEvent.press(screen.getByLabelText("Profile"));
  expect(navigate).toHaveBeenCalledTimes(1);
});
