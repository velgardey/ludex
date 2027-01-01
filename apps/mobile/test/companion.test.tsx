import React from "react";
import {
  fireEvent,
  fireEventAsync,
  renderAsync,
} from "@testing-library/react-native";
import { PaperProvider } from "react-native-paper";
import Companion from "../src/app/companion";
import { useLudex } from "../src/state";

jest.mock("../src/state", () => ({ useLudex: jest.fn() }));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);

test("chat prompts prepare a draft, preserve consent preferences and only log after confirmation", async () => {
  const prompt = "I watched Better Call Saul through episode 3";
  const saveSettings = jest.fn();
  const refresh = jest.fn();
  const empty = { status: "ready", cloudConsent: false, messages: [] };
  const proposal = {
    id: "m1",
    role: "assistant",
    text: "Add a rating?",
    createdAt: "2026-01-12T09:00:00Z",
    actions: [
      {
        id: "p1",
        label: "Better Call Saul",
        summary: "Through episode 3",
        status: "pending",
        acceptsRating: true,
      },
    ],
  };
  const request = jest
    .fn()
    .mockResolvedValueOnce(empty)
    .mockResolvedValueOnce({ ...empty, cloudConsent: true })
    .mockResolvedValueOnce({
      status: "fallback",
      message: {
        id: "u1",
        role: "user",
        text: prompt,
        createdAt: "2026-01-12T09:00:00Z",
      },
      assistantMessage: proposal,
    })
    .mockResolvedValueOnce({ status: "confirmed" })
    .mockResolvedValueOnce({ ...empty, cloudConsent: true, messages: [] });
  jest.mocked(useLudex).mockReturnValue({
    client: { request },
    ready: true,
    reducedMotion: true,
    session: { user: { id: "rea" } },
    settings: { region: "IN", notificationPreferences: { likes: false } },
    saveSettings,
    refresh,
  } as unknown as ReturnType<typeof useLudex>);
  const screen = await renderAsync(
    <PaperProvider>
      <Companion />
    </PaperProvider>,
  );
  await fireEventAsync.press(await screen.findByText("Enable AI replies"));
  expect(saveSettings).toHaveBeenCalledWith({
    notificationPreferences: { likes: false, aiCloudConsent: true },
  });
  fireEvent.press(screen.getByText(prompt));
  expect(screen.getByLabelText("Message Luna").props.value).toBe(prompt);
  expect(request).toHaveBeenCalledTimes(2);
  await fireEventAsync.press(screen.getByLabelText("Send message"));
  expect(request).toHaveBeenNthCalledWith(3, "/assistant/messages", {
    text: prompt,
    requestId: expect.any(String),
  });
  expect(refresh).not.toHaveBeenCalled();
  fireEvent.changeText(
    screen.getByLabelText("Optional rating out of 10"),
    "8.5",
  );
  await fireEventAsync.press(screen.getByLabelText("Confirm Better Call Saul"));
  expect(request).toHaveBeenCalledWith(
    "/assistant/actions/p1/confirm",
    { rating: 8.5 },
    "POST",
  );
  expect(refresh).toHaveBeenCalledWith(true);
});
