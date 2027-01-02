import React from "react";
import { fireEvent, fireEventAsync, renderAsync } from "@testing-library/react-native";
import { PaperProvider } from "react-native-paper";
import { TitleChat } from "../src/features/TitleChat";
import { useLudex } from "../src/state";

jest.mock("../src/state", () => ({ useLudex: jest.fn() }));

const request = jest.fn();
const saveSettings = jest.fn();
function account(user: string | null, consent = true) {
  jest.mocked(useLudex).mockReturnValue({
    session: user ? { user: { id: user } } : null,
    ready: true,
    reducedMotion: true,
    client: { request },
    settings: { notificationPreferences: { likes: false, aiCloudConsent: consent } },
    saveSettings,
  } as unknown as ReturnType<typeof useLudex>);
}
function chat(id = "film") {
  return (
    <PaperProvider>
      <TitleChat title={{ id, title: "A film", media: "movie", providerIds: {} }} />
    </PaperProvider>
  );
}

beforeEach(() => jest.clearAllMocks());

test("guests and hidden titles have no chat, enabling cloud preserves other preferences", async () => {
  account(null);
  const screen = await renderAsync(chat());
  expect(screen.queryByText("Ask about this title")).toBeNull();
  account("reader", false);
  await screen.rerenderAsync(chat("hidden"));
  expect(screen.queryByText("Ask about this title")).toBeNull();
  await screen.rerenderAsync(chat());
  fireEvent.press(screen.getByText("Ask about this title"));
  expect(screen.queryByLabelText("Your question")).toBeNull();
  await fireEventAsync.press(screen.getByText("Enable cloud context"));
  expect(saveSettings).toHaveBeenCalledWith({
    notificationPreferences: { likes: false, aiCloudConsent: true },
  });
  expect(request).not.toHaveBeenCalled();
});

test("keeps the last twelve messages in context and isolates spoilers, titles and accounts", async () => {
  account("reader");
  const screen = await renderAsync(chat());
  fireEvent.press(screen.getByText("Ask about this title"));
  expect(screen.getByLabelText("Your question").props.maxLength).toBe(1500);
  for (let i = 0; i < 8; i++) {
    request.mockResolvedValueOnce({ text: "Reply " + i });
    fireEvent.changeText(screen.getByLabelText("Your question"), "Question " + i);
    fireEvent.press(screen.getByLabelText("Send message"));
    await screen.findByText("Reply " + i);
  }
  const [path, body] = request.mock.calls[7];
  expect(path).toBe("/assistant/title-chat");
  expect(body).toMatchObject({
    titleId: "film",
    text: "Question 7",
    spoilers: false,
    requestId: expect.any(String),
  });
  expect(body.history).toHaveLength(12);
  expect(body.history[0]).toEqual({ role: "user", text: "Question 1" });
  fireEvent.press(screen.getByText("Discuss the ending"));
  expect(screen.queryByText("Reply 7")).toBeNull();
  request.mockResolvedValueOnce({ text: "The ending" });
  fireEvent.changeText(screen.getByLabelText("Your question"), "Why?");
  fireEvent.press(screen.getByLabelText("Send message"));
  await screen.findByText("The ending");
  expect(request.mock.calls[8][1]).toMatchObject({ spoilers: true, history: [] });
  fireEvent.press(screen.getByLabelText("Close chat"));
  fireEvent.press(screen.getByText("Ask about this title"));
  expect(screen.queryByText("The ending")).toBeNull();
  expect(screen.getByText("Reply 7")).toBeTruthy();
  fireEvent.press(screen.getByText("Discuss the ending"));
  expect(screen.getByText("The ending")).toBeTruthy();
  await screen.rerenderAsync(chat("another"));
  expect(screen.queryByText("The ending")).toBeNull();
  fireEvent.press(screen.getByText("Ask about this title"));
  fireEvent.changeText(screen.getByLabelText("Your question"), "Private draft");
  account("someone else");
  await screen.rerenderAsync(chat("another"));
  fireEvent.press(screen.getByText("Ask about this title"));
  expect(screen.queryByText("Reply 7")).toBeNull();
  expect(screen.queryByText("The ending")).toBeNull();
  expect(screen.queryByDisplayValue("Private draft")).toBeNull();
});
