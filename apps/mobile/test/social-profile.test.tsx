import React from "react";
import {
  fireEventAsync,
  renderAsync,
  waitFor,
} from "@testing-library/react-native";
import { PaperProvider } from "react-native-paper";
import Profile from "../src/app/profile";
import { useLudex } from "../src/state";

jest.mock("../src/state", () => ({ useLudex: jest.fn() }));
jest.mock("expo-router", () => ({
  router: { back: jest.fn() },
  useLocalSearchParams: () => ({ id: "other" }),
}));
jest.mock("../src/features/profile/ProfileView", () => ({
  ProfileView: () => null,
}));

test("only an incoming request can be accepted, then the feed and profile refresh", async () => {
  const status = { following: true, followers: 2, followingCount: 3 };
  const refresh = jest.fn();
  const client = {
    socialStatus: jest
      .fn()
      .mockResolvedValueOnce({
        ...status,
        friendship: { status: "pending", requestedBy: "other" },
      })
      .mockResolvedValue({
        ...status,
        friendship: { status: "accepted", requestedBy: "other" },
      }),
    discoverUsers: async () => [],
    readShowcase: async () => ({
      shelves: [{ itemIds: ["new", "new", "hidden", "saved"] }],
    }),
    setFriendship: jest.fn(),
    getTitle: jest.fn().mockResolvedValue({ id: "new" }),
  };
  jest
    .mocked(useLudex)
    .mockReturnValue({
      client,
      catalog: [{ id: "saved" }],
      session: { user: { id: "me" } },
      refresh,
      setNotice: jest.fn(),
    } as unknown as ReturnType<typeof useLudex>);
  const screen = await renderAsync(
    <PaperProvider>
      <Profile />
    </PaperProvider>,
  );
  await waitFor(() => expect(client.getTitle).toHaveBeenCalledTimes(1));
  expect(client.getTitle).toHaveBeenCalledWith("new");
  expect(screen.queryByText("Add friend")).toBeNull();
  await fireEventAsync.press(await screen.findByText("Accept request"));
  expect(client.setFriendship).toHaveBeenCalledWith("other", "accept");
  expect(refresh).toHaveBeenCalledWith(true);
  expect(await screen.findByText("Remove friend")).toBeTruthy();
  expect(screen.queryByText("Decline")).toBeNull();
});
