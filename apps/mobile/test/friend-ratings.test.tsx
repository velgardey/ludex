import React from "react";
import { View } from "react-native";
import { fireEvent, renderAsync } from "@testing-library/react-native";
import { router } from "expo-router";
import { LudexClient } from "@ludex/client";
import { FriendRatings } from "../src/FriendRatings";

jest.mock("../src/state", () => ({ useLudex: () => ({ reducedMotion: true }) }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

test("friend ratings link to the author and disappear on a different title", async () => {
  const client = new LudexClient({ fetch: jest.fn() });
  jest.spyOn(client, "readFriendRatings").mockResolvedValueOnce([
    { author: { id: "a", displayName: "Bea", roles: ["user"] }, rating: 8.5 },
    { author: { id: "b", displayName: "Ari", roles: ["user"] }, rating: 7.5 },
  ]).mockResolvedValueOnce([]);
  const screen = await renderAsync(<View><FriendRatings key="film" client={client} titleId="film" /></View>);
  expect(screen.getByText("Average 8.0 / 10")).toBeTruthy();
  fireEvent.press(screen.getByText("Bea"));
  expect(router.push).toHaveBeenCalledWith({ pathname: "/profile", params: { id: "a" } });
  await screen.rerenderAsync(<View><FriendRatings key="show" client={client} titleId="show" /></View>);
  expect(screen.queryByText("Bea")).toBeNull();
});
