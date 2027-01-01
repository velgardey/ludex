import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { PaperProvider } from "react-native-paper";
import { router } from "expo-router";
import Auth from "../src/app/auth";
import { useLudex } from "../src/state";

jest.mock("../src/state", () => ({ useLudex: jest.fn() }));
jest.mock("expo-router", () => ({ router: { replace: jest.fn() } }));

test("a new Android user can retry unavailable sign-in and continue with Google directly", async () => {
  const googleLogin = jest.fn().mockResolvedValue(undefined);
  const request = jest.fn().mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValue({ googleEnabled: true, localEnabled: false });
  jest.mocked(useLudex).mockReturnValue({
    googleLogin, client: { request }, reducedMotion: true,
  } as unknown as ReturnType<typeof useLudex>);
  const screen = render(<PaperProvider><Auth /></PaperProvider>);
  fireEvent.press(await screen.findByText("Try again"));
  fireEvent.press(await screen.findByLabelText("Continue with Google"));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
  expect(googleLogin).toHaveBeenCalledWith();
  expect(screen.queryByText(/invitation|invite code/i)).toBeNull();
  expect(screen.queryByText("Sign in locally")).toBeNull();
});
