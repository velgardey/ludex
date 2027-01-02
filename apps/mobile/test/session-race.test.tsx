import { act, renderHook, waitFor } from "@testing-library/react-native";
import { LudexProvider, useLudex } from "../src/state";
import { openOwnerStore } from "../src/storage/database";

jest.mock("../src/auth/session", () => ({
  restoreSession: async () => ({ token: "first", user: { id: "owner" } }),
  clearSession: async () => {},
}));
jest.mock("../src/storage/database", () => ({ openOwnerStore: jest.fn() }));
jest.mock("@ludex/client", () => ({
  ...jest.requireActual("@ludex/client"),
  LudexClient: jest.fn(() => ({
    setToken: jest.fn(),
    logout: async () => {},
    searchCatalog: async () => [],
    readLibrary: async () => [],
    readFeed: jest.fn(async () => ({ items: [{ id: "private" }], etag: "first" })),
    readShowcase: async () => null,
    getSettings: async () => ({}),
  })),
}));

test("cache writes finishing after logout cannot republish private activity", async () => {
  let release!: () => void;
  const writing = new Promise<void>((resolve) => { release = resolve; });
  const cache = jest.fn(() => writing);
  jest.mocked(openOwnerStore).mockResolvedValue({
    store: { cached: async () => null, pending: async () => [], purge: jest.fn(), cache },
    close: jest.fn(),
  } as unknown as Awaited<ReturnType<typeof openOwnerStore>>);
  const { result } = renderHook(useLudex, { wrapper: LudexProvider });
  await waitFor(() => expect(cache).toHaveBeenCalled());
  await act(async () => { await result.current.logout(); });
  expect(result.current.session).toBeNull();
  await act(async () => { release(); });
  expect(result.current.feed.items).toEqual([]);
  expect(result.current.newFeed).toBeNull();
});

test("a late friends response cannot replace the following feed", async () => {
  jest.mocked(openOwnerStore).mockResolvedValue({
    store: { cached: async () => null, pending: async () => [], cache: async () => {} },
    close: jest.fn(),
  } as unknown as Awaited<ReturnType<typeof openOwnerStore>>);
  const { result } = renderHook(useLudex, { wrapper: LudexProvider });
  await waitFor(() => expect(result.current.feed.etag).toBe("first"));
  const read = jest.mocked(result.current.client.readFeed);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  read.mockImplementationOnce(async () => {
    await gate;
    return { items: [], etag: "late" };
  });
  act(() => { result.current.selectFeed("friends"); });
  expect(result.current.feed.items).toEqual([]);
  expect(read).toHaveBeenLastCalledWith({ filter: "friends", limit: 20 });
  await act(async () => { await result.current.selectFeed("following"); });
  await act(async () => { release(); });
  expect(result.current.feed.etag).toBe("first");
  expect(result.current.feedFilter).toBe("following");
  expect(result.current.changingFeed).toBe(false);
});
