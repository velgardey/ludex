"use client";
import { posterMotion } from "./posterMotion";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowsClockwise,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookmarkSimple,
  Check,
  Compass,
  SquaresFour,
  FilmSlate,
  GameController,
  GearSix,
  House,
  LockSimple,
  MagnifyingGlass,
  Plus,
  Sidebar,
  SignOut,
  Sparkle,
  Stack,
  Television,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import type { Activity, BrowseQuery, CatalogHit, Showcase, User } from "@ludex/client";
import { useLudex } from "./hooks/useLudex";
import {
  Collections,
  ReviewEditor,
  Moderation,
} from "./components/JournalTools";
import { makeLog } from "./commands";
import { Feed } from "./components/Feed";
import { PremiereStage } from "./components/PremiereStage";
import { LogPicker } from "./components/LogPicker";
import { Browse } from "./components/Browse";
import { Library } from "./components/Library";
import { Profile } from "./components/Profile";
import { Companion } from "./components/Companion";
import { TitleDetails } from "./components/TitleDetails";
import { TitleChat } from "./components/TitleChat";
import { Connections } from "./components/Connections";
import { Plans } from "./components/Plans";
import { AuthForm, LogForm, ShowcaseEditor } from "./components/Forms";
import { ArtworkEnabled, Artwork, Avatar, Empty, Modal } from "./components/Primitives";
type Page =
  | "feed"
  | "library"
  | "browse"
  | "discover"
  | "profile"
  | "title"
  | "activity"
  | "collection"
  | "settings"
  | "moderation"
  | "plan";
const navigation = [
  { id: "feed", label: "Feed", icon: House },
  { id: "library", label: "Library", icon: Stack },
  { id: "browse", label: "Browse", icon: SquaresFour },
  { id: "discover", label: "Discover", icon: Compass },
  { id: "profile", label: "Showcase", icon: BookmarkSimple },
] as const;
function subscribeSidebar(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function readSidebar() {
  try {
    return localStorage.getItem("ludex-sidebar") === "collapsed";
  } catch {
    return false;
  }
}

export function LudexApp({ initialPage = "feed" }: { initialPage?: Page }) {
  const data = useLudex();
  const { session, catalog, feed, library, people, showcase, client } = data;
  const savedSidebar = useSyncExternalStore(subscribeSidebar, readSidebar, () => false);
  const [sidebarOverride, setCollapsed] = useState<boolean>();
  const collapsed = sidebarOverride ?? savedSidebar;
  function toggleSidebar() {
    setCollapsed(!collapsed);
    try {
      localStorage.setItem("ludex-sidebar", collapsed ? "expanded" : "collapsed");
    } catch {
      // The toggle still works for this visit.
    }
  }
  const [page, setPage] = useState<Page>(initialPage),
    [auth, setAuth] = useState<boolean | "login">(false),
    [choosingLog, setChoosingLog] = useState(false),
    [logTitle, setLogTitle] = useState<CatalogHit | null>(null),
    [browseQuery, setBrowseQuery] = useState<BrowseQuery>(),
    [detail, setDetail] = useState<CatalogHit | null>(null),
    [profileUser, setProfileUser] = useState<User | null>(null),
    [editing, setEditing] = useState(false),
    [toast, setToast] = useState(""),
    [search, setSearch] = useState(""),
    [media, setMedia] = useState("All"),
    [searchTitles, setSearchTitles] = useState<CatalogHit[] | null>(null),
    [searchPending, setSearchPending] = useState(false),
    [searchError, setSearchError] = useState(""),
    [discussion, setDiscussion] = useState<Activity | null>(null),
    [replies, setReplies] = useState<
      { id: string; text?: string; author: User; detailHidden: boolean }[]
    >([]),
    [menuActivity, setMenuActivity] = useState<Activity | null>(null),
    [companion, setCompanion] = useState<{prompt: string; user?: string} | null>(null),
    [chat, setChat] = useState<{title: CatalogHit; owner: string} | null>(null),
    [connections, setConnections] = useState(false),
    [settings, setSettings] = useState<Record<string, unknown>>({}),
    [planId, setPlanId] = useState<string>(),
    [notifications, setNotifications] = useState(false),
    [inbox, setInbox] = useState<
      {
        id: string;
        kind: string;
        body: { title?: string; planId?: string };
        createdAt: string;
      }[]
    >([]),
    [inboxError, setInboxError] = useState(""),
    [inboxOwner, setInboxOwner] = useState<string>(),
    [reviewTitle, setReviewTitle] = useState<CatalogHit | null>(null),
    [undo, setUndo] = useState<{
      title: CatalogHit;
      owner: string;
      eventId: string;
      titleId: string;
      version: number;
    } | null>(null),
    [profileShowcase, setProfileShowcase] = useState<Showcase | null>(null);
  const [settingsToken, setSettingsToken] = useState<string | null>(null);
  const artEnabled =
    data.ready &&
    (!session ||
      (settingsToken === session.token && !Boolean(settings.lowData)));
  const scrollPositions = useRef<Record<string, number>>({});
  const replyPending = useRef(false);
  const [replyBusy, setReplyBusy] = useState(false);
  const accountToken = useRef(session?.token);
  useLayoutEffect(() => {
    accountToken.current = session?.token;
  }, [session?.token]);
  useEffect(() => {
    // Let Escape dismiss the native picker before Radix dismisses its dialog.
    if (!CSS.supports("selector(select:open)")) return;
    const keepDialog = (event: KeyboardEvent) => {
      if (event.key === "Escape" && document.querySelector('[role="dialog"] select:open')) {
        event.stopPropagation();
      }
    };
    window.addEventListener("keydown", keepDialog, true);
    return () => window.removeEventListener("keydown", keepDialog, true);
  }, []);
  useEffect(() => {
    let active = true;
    if (!notifications || !session) return;
    client
      .request<typeof inbox>("/notifications")
      .then((v) => {
        if (active) {
          setInboxOwner(session.user.id);
          setInbox(v);
          setInboxError("");
        }
      })
      .catch((e) => {
        if (active) {
          setInboxOwner(session.user.id);
          setInboxError(e.message);
        }
      });
    return () => {
      active = false;
    };
  }, [notifications, session, client]);
  const followed = Object.keys(data.social).filter(
    (id) => data.social[id].following,
  );
  useEffect(() => {
    let active = true;
    if (!session) return;
    client
      .getSettings()
      .then((s) => {
        if (!active) return;
        setSettings(s);
        setSettingsToken(session.token);
        document.documentElement.classList.toggle(
          "reduce-motion",
          Boolean(s.reducedMotion),
        );
        document.documentElement.classList.toggle(
          "low-data",
          Boolean(s.lowData),
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [client, session]);
  useEffect(() => {
    const back = () => {
      const name = window.location.pathname.split("/")[1] || "feed";
      setPage(name as Page);
      setPlanId(new URLSearchParams(window.location.search).get("planId") ?? undefined);
      setProfileUser(null);
      setProfileShowcase(null);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  useEffect(() => {
    if (!data.ready) return;
    let active = true;
    const q = new URLSearchParams(window.location.search);
    if (initialPage === "plan" && q.has("planId")) queueMicrotask(() => { if (active) setPlanId(q.get("planId")!); });
    if (initialPage === "title" && q.get("id"))
      client
        .getTitle(q.get("id")!)
        .then((value) => {
          if (active) setDetail(value);
        })
        .catch((e) => {
          if (active) setToast(e.message);
        });
    if (initialPage === "activity" && q.get("id"))
      client
        .readActivity(q.get("id")!)
        .then((value) => {
          if (active) setDiscussion(value);
        })
        .catch((e) => {
          if (active) setToast(e.message);
        });
    if (initialPage === "profile" && q.get("u")) {
      const id = q.get("u")!;
      client
        .discoverUsers()
        .then(
          (users) =>
            active && setProfileUser(users.find((u) => u.id === id) ?? null),
        );
      client
        .readShowcase(id)
        .then((value) => {
          if (active) setProfileShowcase(value);
        })
        .catch((e) => {
          if (active) setToast(e.message);
        });
    }
    return () => {
      active = false;
    };
  }, [data.ready, client, initialPage]);
  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(timeout);
  }, [toast]);
  const notify = (msg: string) => setToast(msg);
  const requireAccount = (fn: () => void) => {
    if (!session) setAuth(true);
    else fn();
  };
  const chooseLog = () => requireAccount(() => setChoosingLog(true));
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      const result = await fn();
      if (
        result &&
        typeof result === "object" &&
        "status" in result &&
        result.status !== "accepted"
      )
        throw new Error(
          result.status === "conflict"
            ? "Your journal changed. Refresh and review this action."
            : "The action was rejected. Review and try again.",
        );
      notify(msg);
      await data.refresh();
    } catch (e) {
      notify(
        e instanceof Error
          ? e.message
          : "Could not complete that action. Try again.",
      );
    }
  };
  const go = (next: Page, selectedPlan?: string) => {
    setPlanId(selectedPlan);
    if (next !== "browse") setBrowseQuery(undefined);
    scrollPositions.current[page] = window.scrollY;
    setPage(next);
    document.getElementById("journal")?.focus({ preventScroll: true });
    setMedia("All");
    setSearch("");
    setSearchTitles(null);
    setSearchPending(false);
    setSearchError("");
    setProfileUser(null);
    setProfileShowcase(null);
    window.history.pushState(null, "", next === "feed" ? "/" : `/${next}/` + (selectedPlan ? "?planId="+encodeURIComponent(selectedPlan) : ""));
    requestAnimationFrame(() =>
      window.scrollTo({
        top: scrollPositions.current[next] ?? 0,
        behavior: "instant",
      }),
    );
  };
  const openTitle = (t: CatalogHit) => {
    if (t.id !== "hidden") setDetail(t);
  };
  const save = (t: CatalogHit) => {
    if (t.id === "hidden") return;
    if (library.some((i) => i.titleId === t.id)) {
      notify(`${t.title} is already in your library`);
      return;
    }
    return requireAccount(
      () =>
        void run(
          () =>
            client.editLibrary({
              commandId: crypto.randomUUID(),
              titleId: t.id,
              baseVersion:
                library.find((i) => i.titleId === t.id)?.version ?? 0,
              patch: { state: "planned" },
            }),
          `${t.title} saved to your library`,
        ),
    );
  };
  const editItem = (t: CatalogHit, patch: Record<string, unknown>) =>
    requireAccount(
      () =>
        void run(
          () =>
            client.editLibrary({
              commandId: crypto.randomUUID(),
              titleId: t.id,
              baseVersion:
                library.find((i) => i.titleId === t.id)?.version ?? 0,
              patch,
            }),
          "Library updated",
        ),
    );
  const openProfile = (u: User) => {
    if (!u) return;
    setProfileUser(u);
    setPage("profile");
    window.history.pushState(
      null,
      "",
      `/profile/?u=${encodeURIComponent(u.id)}`,
    );
    const owner = accountToken.current;
    client
      .readShowcase(u.id)
      .then((value) => {
        if (owner === accountToken.current) setProfileShowcase(value);
      })
      .catch((e) => {
        if (owner === accountToken.current) notify(e.message);
      });
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const follow = (u: User) =>
    requireAccount(
      () =>
        void run(
          async () => {
            const isFollowing = followed.includes(u.id);
            await client.follow(u.id, !isFollowing);
          },
          followed.includes(u.id)
            ? `Unfollowed ${u.displayName}`
            : `Following ${u.displayName}`,
        ),
    );
  const threadRequest = useRef({ sequence: 0 });
  useEffect(() => {
    const counter = threadRequest.current;
    const request = ++counter.sequence;
    if (!discussion) return;
    client.readReplies(discussion.id).then(
      value => { if (request === counter.sequence) setReplies(value); },
      () => { if (request === counter.sequence) setReplies([]); },
    );
    return () => { counter.sequence++; };
  }, [client, discussion]);
  const showDiscussion = (activity: Activity) => {
    setReplies([]);
    setDiscussion(activity);
  };
  function updateSearch(query: string, format: string) {
    if (query === search && format === media) return;
    setSearch(query);
    setMedia(format);
    setSearchTitles(null);
    setSearchError("");
    setSearchPending(true);
  }
  const activeProfile = profileUser ?? session?.user ?? people[0];
  const activeShowcase = profileUser ? profileShowcase : showcase;
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      if (page !== "discover") return;
      setSearchPending(true);
      try {
        const hits = await client.searchCatalog({
          text: search,
          media:
            media === "All"
              ? undefined
              : media.toLowerCase() === "films"
                ? "movie"
                : media.toLowerCase() === "series"
                  ? "show"
                  : "game",
        });
        if (active) {
          setSearchTitles(hits);
          setSearchError("");
        }
      } catch (e) {
        if (active) {
          setSearchTitles(null);
          setSearchError(e instanceof Error ? e.message : "Search unavailable");
        }
      } finally {
        if (active) setSearchPending(false);
      }
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [page, search, media, client]);
  const filteredCatalog = (searchTitles ?? catalog).filter(
    (t) =>
      (media === "All" ||
        t.media ===
          (media === "Films"
            ? "movie"
            : media === "Series"
              ? "show"
              : "game")) &&
      (searchTitles !== null || t.title.toLowerCase().includes(search.trim().toLowerCase())),
  );
  function talkAbout(title: CatalogHit) {
    setDetail(null);
    setToast("");
    if (session) setChat({ title, owner: session.user.id });
    else setAuth("login");
  }
  function askCompanion(prompt: string) {
    setCompanion({ prompt, user: session?.user.id });
  }
  const byTitle = new Map(catalog.map(t => [t.id, t]));
  const current = library
    .filter(i => !i.archived && i.state === "active")
    .sort((a,b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))
    .map(i => byTitle.get(i.titleId))
    .filter(t => t !== undefined);
  const railWorks = session ? current : catalog.slice(1, 3);
  return (
    <ArtworkEnabled value={artEnabled}>
    <div className={`app-shell ${page === "profile" ? "profile-page" : ""}`}>
      <a href="#journal" className="skip-link">Skip to content</a>
      <aside id="journal-sidebar" className={collapsed ? "sidebar compact" : "sidebar"} aria-label="Journal controls">
        <Link href="/" className="brand" aria-label="Ludex home">
          <b>ludex</b>
          <FilmSlate size={24} weight="fill" />
        </Link>
        <div className="sidebar-rule" />
        <nav aria-label="Main navigation">
          {navigation.map((n) => (
            <button
              key={n.id}
              aria-label={n.label}
              title={collapsed ? n.label : undefined}
              aria-current={page === n.id ? "page" : undefined}
              className={`nav-item ${page === n.id ? "active" : ""}`}
              onClick={() => go(n.id)}
            >
              <n.icon size={21} weight={page === n.id ? "fill" : "regular"} />
              <span>{n.label}</span>
              {page === n.id && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <button
          className="log-button"
          aria-label="Log an entry"
          title={collapsed ? "Log an entry" : undefined}
          onClick={chooseLog}
        >
          <Plus size={20} /> <span>Log an entry</span>
        </button>
        <button className="assistant-entry" aria-label="Your companion" title={collapsed ? "Your companion" : undefined} onClick={() => askCompanion("")}>
          {artEnabled ? <span className="luna-mark" aria-hidden /> : <Sparkle size={18} />}
          <span>Your companion</span>
          <ArrowUpRight size={15} />
        </button>
        <div className="sidebar-bottom">
          <button
            className="account-button"
            aria-label={session ? "Account settings" : "Guest · Join the private beta"}
            title={collapsed ? (session ? "Account settings" : "Sign in") : undefined}
            onClick={() => (session ? go("settings") : setAuth(true))}
          >
            <Avatar
              name={session?.user.displayName ?? "Your journal"}
              size={34}
            />
            <span>
              <strong>
                {session?.user.displayName ?? "Guest"}
              </strong>
              <small>
                {session ? "Your personal journal" : "Join the private beta"}
              </small>
            </span>
            <GearSix size={17} />
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="mobile-brand">
            ludex
            <FilmSlate size={19} weight="fill" />
          </div>
          <div className="breadcrumbs">
            <button
              className="icon-button sidebar-toggle"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
              aria-controls="journal-sidebar"
              onClick={toggleSidebar}
            >
              <Sidebar size={22} weight={collapsed ? "regular" : "duotone"} />
            </button>
            {page === "feed"
              ? "Journal"
              : page === "profile"
                ? "Showcase"
                : page === "library"
                  ? "Your collection"
                  : "Browse Ludex"}
          </div>
          <div className="topbar-actions">
            <button className="icon-button mobile-luna" aria-label="Your companion" onClick={() => askCompanion("")}>
              {artEnabled ? <span className="luna-mark" aria-hidden /> : <Sparkle size={20} />}
            </button>
            <button
              className="icon-button"
              aria-label="Search Ludex" aria-current={page === "discover" ? "page" : undefined}
              onClick={() => go("discover")}
            >
              <MagnifyingGlass size={21} />
            </button>
            <button
              className="icon-button notification-trigger"
              aria-label="Notifications"
              onClick={() => {
                setInboxOwner(undefined);
                setNotifications(true);
              }}
            >
              <Bell size={20} />
            </button>
            <span className="topbar-divider" />
            {session ? (
              <button
                className="icon-button"
                aria-label="Your profile"
                onClick={() => go("profile")}
              >
                <Avatar name={session.user.displayName} size={29} />
              </button>
            ) : (
              <button
                className="text-button join"
                onClick={() => setAuth(true)}
              >
                Join Ludex <ArrowUpRight size={15} />
              </button>
            )}
          </div>
        </header>
        <div
          className={`content-layout ${page === "profile" || page === "browse" ? "wide-content" : ""}`}
        >
          <main className="main-content" id="journal" tabIndex={-1}>
            {!session && (
              <div className="preview-label">
                <em>Guest mode</em>
                <span>
                  Save titles and follow friends.
                </span>
                <button onClick={() => setAuth("login")}>
                  Sign in <ArrowUpRight size={12} />
                </button>
              </div>
            )}
            {data.error && (
              <div className="connection-error" role="alert">
                <WarningCircle size={18} />
                <div>
                  <strong>We couldn’t reach your journal.</strong>
                  <p>
                    {data.error}
                  </p>
                </div>
                <button onClick={() => void data.refresh()}>Retry</button>
              </div>
            )}
            {page === "feed" && (
              <>
                <PremiereStage
                  mode="feed"
                  artEnabled={artEnabled}
                  catalog={catalog}
                  onTitle={openTitle}
                  onAction={chooseLog}
                />
                {!session ? (
                  <section className="guest-program">
                    <div className="section-heading">
                      <h2>On the program</h2>
                      <button onClick={() => go("browse")}>Browse all <ArrowUpRight size={16} /></button>
                    </div>
                    {catalog.slice(0, 5).map((title, index) => (
                      <button key={title.id} className="program-row" onClick={() => openTitle(title)}>
                        <span aria-hidden="true">0{index+1}</span>
                        <strong>{title.title}</strong>
                        <small>{title.media === "game" ? "Game" : title.media === "movie" ? "Film" : "Series"}</small>
                        <ArrowUpRight size={17} />
                      </button>
                    ))}
                    {!catalog.length && <p>Explore the catalog or start a journal to collect your favorites.</p>}
                  </section>
                ) : <>
                <div className="feed-filter">
                  <div>
                    <button
                      className={
                        data.feedFilter === "following" ? "selected" : ""
                      }
                      aria-pressed={data.feedFilter === "following"}
                      onClick={() => data.setFeedFilter("following")}
                    >
                      Following
                    </button>
                    <button
                      className={
                        data.feedFilter === "friends" ? "selected" : ""
                      }
                      aria-pressed={data.feedFilter === "friends"}
                      onClick={() => data.setFeedFilter("friends")}
                    >
                      Friends
                    </button>
                  </div>
                  <button
                    className="feed-order"
                    onClick={() => void data.refresh()}
                  >
                    Refresh <ArrowsClockwise size={13} />
                  </button>
                </div>
                {session && data.newFeed && (
                  <button className="new-items" onClick={data.acceptNewFeed}>
                    New moments are waiting <ArrowUpRight size={14} />
                  </button>
                )}
                <Feed
                  mode={data.mode} setMode={data.setMode}
                  items={feed}
                  people={people}
                  onTitle={openTitle}
                  onProfile={openProfile}
                  onSave={save}
                  onReact={(a) =>
                    requireAccount(
                      () =>
                        void run(
                          () => client.react(a.id, !a.likedByViewer),
                          a.likedByViewer
                            ? "Reaction removed"
                            : "A little appreciation, sent",
                        ),
                    )
                  }
                  onDiscuss={showDiscussion}
                  onMenu={setMenuActivity}
                />
                {data.cursor && <button className="button secondary" disabled={data.paging} onClick={()=>void data.loadOlder()}>{data.paging?"Loading…":"Older posts"}</button>}
                </>}
              </>
            )}
            {page === "browse" && (
              <Browse owner={session?.user.id} key={JSON.stringify([session?.user.id,browseQuery])} initialQuery={browseQuery} client={client} catalog={catalog} library={library} onTitle={openTitle} />
            )}
            {page === "library" && (
              <Library
                owner={session?.user.id}
                key={session?.user.id ?? "guest"}
                client={client}
                onAsk={askCompanion}
                catalog={catalog}
                items={library}
                onAdd={chooseLog}
                onTitle={openTitle}
                onLog={(t) => requireAccount(() => setLogTitle(t))}
                onEdit={editItem}
                isPreview={!session}
              />
            )}
            {page === "profile" && !activeProfile && data.ready && (
              <section className="guest-showcase">
                {artEnabled && <div className="showcase-illustration" aria-hidden="true" />}
                <h1>Your <em>showcase</em></h1>
                <p>Choose a featured title and arrange your favorite films, shows and games.</p>
                <button className="button" onClick={() => setAuth(true)}>Create your showcase</button>
              </section>
            )}
            {page === "profile" && activeProfile && (
              <Profile
                user={activeProfile}
                showcase={activeShowcase}
                catalog={catalog}
                owner={!profileUser || profileUser.id === session?.user.id}
                onEdit={() => requireAccount(() => setEditing(true))}
                onTitle={openTitle}
                onFollow={() => follow(activeProfile)}
                following={followed.includes(activeProfile.id)}
                friendship={data.social[activeProfile.id]?.friendship}
                onFriend={(action) =>
                  requireAccount(
                    () =>
                      void run(
                        () => client.setFriendship(activeProfile.id, action),
                        action === "accept"
                          ? "You are now friends"
                          : action === "remove"
                            ? "Friendship removed"
                            : "Friend request sent",
                      ),
                  )
                }
                viewerId={session?.user.id}
                onCollections={() => go("collection")}
              />
            )}
            {page === "discover" && (
              <>
                <PremiereStage
                  mode="discover"
                  artEnabled={artEnabled}
                  catalog={catalog}
                  onTitle={openTitle}
                  onAction={() =>
                    document
                      .querySelector<HTMLInputElement>(
                        '[aria-label="Search catalog"]',
                      )
                      ?.focus()
                  }
                />
                <label className="search-field">
                  <MagnifyingGlass size={21} />
                  <input
                    value={search}
                    onChange={(e) => updateSearch(e.target.value, media)}
                    placeholder="Find films, series, games and people"
                    aria-label="Search catalog"
                  />

                </label>
                <div className="content-toolbar">
                  <div className="segmented">
                    {["All", "Films", "Series", "Games"].map((f) => (
                      <button
                        aria-pressed={media === f}
                        className={media === f ? "selected" : ""}
                        onClick={() => updateSearch(search, f)}
                        key={f}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="discover-grid">
                  {searchPending ? (
                    <p role="status">Searching the catalog…</p>
                  ) : null}
                  {searchError ? <p role="alert">{searchError}</p> : null}
                  {!searchPending && !searchError && searchTitles && !filteredCatalog.length && (
                    <p role="status" className="no-results">
                      {search ? "No matching titles. Try a shorter name or another format." : "No titles available for this selection yet."}
                    </p>
                  )}
                  {filteredCatalog.map((t) => (
                    <button
                      className="discover-title"
                      {...posterMotion}
                      onClick={() => openTitle(t)}
                      key={t.id}
                    >
                      <Artwork title={t} />
                      <strong>{t.title}</strong>
                      <span>
                        {t.year} · {t.media}
                      </span>
                    </button>
                  ))}
                </div>
                <section className="people-section">
                  <div className="section-heading">
                    <h2>Members</h2>
                    <span>Browse profiles</span>
                  </div>
                  {people
                    .filter(
                      (u) =>
                        u.id !== session?.user.id &&
                        u.displayName
                          .toLowerCase()
                          .includes(search.toLowerCase()),
                    )
                    .map((u) => (
                      <div className="person-row" key={u.id}>
                        <button onClick={() => openProfile(u)}>
                          <Avatar name={u.displayName} />
                          <span>
                            <strong>{u.displayName}</strong>
                            <small>
                              {u.bio ?? "Ludex member"}
                            </small>
                          </span>
                        </button>
                        <button
                          className="tiny-button"
                          onClick={() => follow(u)}
                        >
                          {followed.includes(u.id) ? (
                            <Check size={13} />
                          ) : (
                            <Plus size={13} />
                          )}{" "}
                          {followed.includes(u.id) ? "Following" : "Follow"}
                        </button>
                      </div>
                    ))}
                </section>
              </>
            )}
            {page === "settings" && (
              <>
                <div className="page-heading">
                  <div>
                    <h1>
                      On your terms<span>.</span>
                    </h1>
                    <p>Your journal, your boundaries.</p>
                  </div>
                </div>
                {session ? (
                  <div className="settings-list">
                    <section>
                      <h2>Comfort & preferences</h2>
                      <label>
                        Home region
                        <select
                          value={String(settings.region ?? "US")}
                          onChange={(e) =>
                            setSettings((s) => ({
                              ...s,
                              region: e.target.value,
                            }))
                          }
                        >
                          <option value="US">United States</option>
                          <option value="GB">United Kingdom</option>
                          <option value="IN">India</option>
                          <option value="CA">Canada</option>
                          <option value="AU">Australia</option>
                        </select>
                      </label>
                      <label>
                        <span>Low-data artwork</span>
                        <input
                          type="checkbox"
                          checked={Boolean(settings.lowData)}
                          onChange={(e) => {
                            setSettings((s) => ({
                              ...s,
                              lowData: e.target.checked,
                            }));
                            document.documentElement.classList.toggle(
                              "low-data",
                              e.target.checked,
                            );
                          }}
                        />
                      </label>
                      <label>
                        <span>Reduce motion</span>
                        <input
                          type="checkbox"
                          checked={Boolean(settings.reducedMotion)}
                          onChange={(e) => {
                            setSettings((s) => ({
                              ...s,
                              reducedMotion: e.target.checked,
                            }));
                            document.documentElement.classList.toggle(
                              "reduce-motion",
                              e.target.checked,
                            );
                          }}
                        />
                      </label>
                      <button
                        className="button"
                        onClick={() =>
                          void run(
                            () => client.saveSettings(settings),
                            "Preferences saved",
                          )
                        }
                      >
                        Save preferences
                      </button>
                    </section>
                    <section>
                      <h2>Export journal</h2>
                      <p>
                        Export your library, logs, reviews and source records.
                      </p>
                      <button
                        className="button secondary"
                        onClick={() =>
                          void run(async () => {
                            const result = await client.exportAccount();
                            const payload = await client.request(
                              "/account/download?id=" +
                                encodeURIComponent(result.downloadId),
                            );
                            const url = URL.createObjectURL(
                              new Blob([JSON.stringify(payload, null, 2)], {
                                type: "application/json",
                              }),
                            );
                            const anchor = document.createElement("a");
                            anchor.href = url;
                            anchor.download = "ludex-journal.json";
                            anchor.click();
                            setTimeout(() => URL.revokeObjectURL(url), 1000);
                          }, "Your export is ready")
                        }
                      >
                        Export my journal <ArrowUpRight size={16} />
                      </button>
                    </section>
                    <section>
                      <h2>Imports and plans</h2>
                      <p>
                        Move your viewing history here or schedule a watch party.
                      </p>
                      <button
                        className="button secondary"
                        onClick={() => setConnections(true)}
                      >
                        Connections & imports <ArrowUpRight size={16} />
                      </button>
                      <button
                        className="button secondary"
                        onClick={() => go("plan")}
                      >
                        Shared watch & play plans <ArrowUpRight size={16} />
                      </button>
                    </section>
                    <section>
                      <h2>Cloud replies</h2>
                      <p>Manage Luna’s access to your journal and clear saved companion messages.</p>
                      <button className="button secondary" onClick={() => askCompanion("")}>
                        Manage cloud context <ArrowUpRight size={16} />
                      </button>
                    </section>
                    <section>
                      <h2>Account</h2>
                      {session.user.roles.includes("moderator") && (
                        <button
                          className="button secondary"
                          onClick={() => go("moderation")}
                        >
                          Open moderation workspace
                        </button>
                      )}
                      <button
                        className="button secondary"
                        onClick={() => {
                          setDiscussion(null);
                          setReplies([]);
                          setProfileUser(null);
                          setProfileShowcase(null);
                          setReviewTitle(null);
                          setLogTitle(null);
                          setUndo(null);
                          setMenuActivity(null);
                          setEditing(false);
                          setSettings({});
                          setSettingsToken(null);
                          setChoosingLog(false);
                          document.documentElement.classList.remove(
                            "reduce-motion",
                            "low-data",
                          );
                          void data
                            .logout()
                            .catch(() =>
                              notify(
                                "Signed out locally. Session revocation could not reach the server.",
                              ),
                            );
                        }}
                      >
                        <SignOut size={16} /> Sign out
                      </button>
                      <button
                        className="text-button danger"
                        onClick={() => {
                          if (
                            confirm(
                              "Delete your account and journal? This cannot be undone.",
                            )
                          )
                            void run(async () => {
                              await client.requestDeletion();
                              await data.logout();
                            }, "Account deleted");
                        }}
                      >
                        Delete my account
                      </button>
                    </section>
                  </div>
                ) : (
                  <Empty
                    title="A space of your own."
                    description="Sign in to manage your journal and preferences."
                    action={
                      <button className="button" onClick={() => setAuth(true)}>
                        Join Ludex
                      </button>
                    }
                  />
                )}
              </>
            )}
            {page === "moderation" && (
              <Moderation
                client={client}
                allowed={Boolean(session?.user.roles.includes("moderator"))}
              />
            )}
            {page === "plan" && (
              <Plans
                initialPlanId={planId}
                milestones={library.flatMap(item=>Array.from(new Set(item.runs.flatMap(run=>run.milestoneIds)),id=>({gameId:item.titleId,id,label:id})))}
                invitees={people.filter(u=>u.id!==session?.user.id).map(u=>({id:u.id,name:u.displayName}))}
                client={client}
                signedIn={Boolean(session)}
                sessionKey={session?.user.id ?? null}
                catalog={catalog}
                onSignIn={() => setAuth(true)}
              />
            )}
            {page === "collection" && (
              <Collections
                client={client}
                catalog={catalog}
                signedIn={Boolean(session)}
                onJoin={() => setAuth(true)}
                onTitle={openTitle}
              />
            )}
            <footer className="journal-footer">
              <span>ludex</span>
              <p>Your film, series and game journal.</p>
            </footer>
          </main>
          {page !== "profile" && page !== "browse" && (
            <aside className="right-rail" aria-label="Titles and people">
              <div className="rail-heading">
                <h2>{session ? "In progress" : "Explore titles"}</h2>
                <span>{session ? "From your library" : "Catalog picks"}</span>
              </div>
              {railWorks.length ? (
                railWorks.map((t) => (
                  <button
                    className="current-work"
                    key={t.id}
                    onClick={() => openTitle(t)}
                  >
                    <Artwork title={t} />
                    <div>
                      <span className="current-type">
                        {t.media === "game" ? (
                          <GameController size={13} />
                        ) : (
                          <Television size={13} />
                        )}{" "}
                        {session ? (t.media === "game" ? "Playing" : "Watching") : t.media}
                      </span>
                      <h3>{t.title}</h3>
                      <p>
                        {t.year} ·{" "}
                        {t.genres?.slice(0, 2).join(" / ") ?? t.media}
                      </p>
                      <span className="continue-text">
                        {session ? "Continue your journal" : "View details"} <ArrowRight size={13} />
                      </span>
                    </div>
                  </button>
                ))
              ) : (
                <p className="rail-empty">
                  Log an episode or game session to pick it up here.
                </p>
              )}
              <div className="rail-divider" />
              {people.some(u => u.id !== session?.user.id) && <>
              <div className="rail-heading">
                <h2>Members</h2>
                <button onClick={() => go("discover")}>
                  Explore <ArrowUpRight size={13} />
                </button>
              </div>
              {people
                .slice(0, 3)
                .filter((u) => u.id !== session?.user.id)
                .map((u) => (
                  <div className="rail-person" key={u.id}>
                    <button onClick={() => openProfile(u)}>
                      <Avatar name={u.displayName} size={34} />
                      <span>
                        <strong>{u.displayName}</strong>
                        <small>
                          {u.bio?.slice(0, 36) ?? "Ludex member"}
                        </small>
                      </span>
                    </button>
                    <button
                      className="icon-button"
                      onClick={() => follow(u)}
                      aria-label={`Follow ${u.displayName}`}
                    >
                      {followed.includes(u.id) ? (
                        <Check size={15} />
                      ) : (
                        <Plus size={15} />
                      )}
                    </button>
                  </div>
                ))}
              </>}
              <div
                className={artEnabled ? "lounge-invite with-art" : "lounge-invite"}
                style={{
                  backgroundImage: artEnabled
                    ? "url(/art/club.webp)"
                    : undefined,
                }}
              >
                <FilmSlate size={23} />
                <h3>Still thinking about it?</h3>
                <p>Open a title to trade theories or talk through the ending with Luna.</p>
                <button onClick={() => go("discover")}>
                  Find a title <ArrowUpRight size={14} />
                </button>
              </div>
            </aside>
          )}
        </div>
      </div>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navigation.filter(n => n.id !== "discover").map((n) => (
          <button
            key={n.id}
            aria-label={n.label}
            title={n.label}
            aria-current={page === n.id ? "page" : undefined}
            className={page === n.id ? "active" : ""}
            onClick={() => go(n.id)}
          >
            <n.icon size={24} weight={page === n.id ? "fill" : "regular"} />
          </button>
        ))}
        <button
          className="mobile-log"
          aria-label="Log an entry"
          onClick={chooseLog}
        >
          <Plus size={24} />
        </button>
      </nav>
      <AuthForm
        key={String(auth)}
        open={Boolean(auth)}
        initialMode={auth === "login" ? "login" : "signup"}
        onClose={() => setAuth(false)}
        onSubmit={data.authenticate}
        busy={data.busy}
      />
      {session && choosingLog && (
        <LogPicker
          client={client}
          titles={[...current, ...catalog.filter(t => !current.includes(t))]}
          onClose={() => setChoosingLog(false)}
          onChoose={(title) => {
            setChoosingLog(false);
            setLogTitle(title);
          }}
        />
      )}
      {session && logTitle && (
        <LogForm
          key={logTitle.id}
          client={client}
          title={logTitle}
          item={library.find((i) => i.titleId === logTitle.id)}
          onClose={() => setLogTitle(null)}
          onSubmit={async (input) => {
            const result = await client.applyProgress(
              makeLog(
                logTitle,
                library.find((i) => i.titleId === logTitle.id),
                input,
              ),
            );
            if (result.status !== "accepted")
              throw new Error(
                result.status === "conflict"
                  ? "Your journal changed. Refresh and try again."
                  : result.code,
              );
            setUndo({
              title: logTitle,
              owner: session.user.id,
              eventId: result.eventId,
              titleId: logTitle.id,
              version: result.version,
            });
            notify(
              input.audience === "private"
                ? "Saved privately."
                : "Journal entry saved.",
            );
            await data.refresh();
          }}
        />
      )}
      {editing && session && showcase && (
        <ShowcaseEditor
          showcase={showcase}
          catalog={catalog}
          onClose={() => setEditing(false)}
          onSave={async (s) => {
            const result = await client.saveShowcase({
              commandId: crypto.randomUUID(),
              baseVersion: showcase.version,
              showcase: s,
            });
            if (result.status !== "accepted")
              throw new Error("Your showcase changed. Refresh and try again.");
            notify("Showcase saved.");
            await data.refresh();
          }}
        />
      )}
      {detail && (
        <TitleDetails
          key={detail.id}
          summary={detail}
          client={client}
          region={String(settings.region ?? "US")}
          item={library.find(i => i.titleId === detail.id)}
          viewerId={session?.user.id}
          onProfile={user => { setDetail(null); openProfile(user); }}
          onAchievementsChanged={session ? data.refresh : undefined}
          onEdit={session ? editItem : undefined}
          onClose={() => setDetail(null)}
          onTalk={talkAbout}
          onLog={title => { setDetail(null); requireAccount(() => setLogTitle(title)); }}
          onReview={title => { setDetail(null); requireAccount(() => setReviewTitle(title)); }}
          onSave={title => { if (!session) setDetail(null); save(title); }}
          onResume={() => {
            setDetail(null);
            askCompanion(`Where did I leave off with ${detail.title}?`);
          }}
          onBrowse={query => {
            setDetail(null);
            setBrowseQuery(query);
            go("browse");
            scrollPositions.current.browse = 0;
          }}
        />
      )}
      {discussion && (
        <Modal
          open
          onClose={() => { setDiscussion(null); setReplies([]); }}
          title="Around this story"
          description={
            discussion.detailHidden
              ? "Details remain hidden at your progress boundary."
              : discussion.title.title
          }
        >
          <div className="discussion-original">
            <Avatar name={discussion.author.displayName} />
            <p>
              {discussion.detailHidden
                ? "A spoiler-safe moment."
                : (discussion.note ?? discussion.caption)}
            </p>
          </div>
          {replies.map((r) => (
            <div className="reply" key={r.id}>
              <Avatar name={r.author.displayName} size={30} />
              <div>
                <strong>{r.author.displayName}</strong>
                <p>{r.detailHidden ? "Reply hidden for spoilers" : r.text}</p>
              </div>
            </div>
          ))}
          <form
            className="form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!session) {
                setAuth(true);
                return;
              }
              if (replyPending.current) return;
              replyPending.current = true;
              const counter = threadRequest.current;
              const request = ++counter.sequence;
              setReplyBusy(true);
              const owner = session.token;
              const form = e.currentTarget;
              const f = new FormData(form);
              try {
                await client.addReply({
                  commandId: crypto.randomUUID(),
                  activityId: discussion.id,
                  text: String(f.get("reply")),
                  spoiler: discussion.spoiler,
                });
                const updated = await client.readReplies(discussion.id);
                if (request !== counter.sequence) return;
                if (accountToken.current !== owner) return;
                setReplies(updated);
                form.reset();
              } catch (err) {
                notify(
                  err instanceof Error ? err.message : "Could not send reply",
                );
              } finally {
                replyPending.current = false;
                setReplyBusy(false);
              }
            }}
          >
            <label>
              Your reply
              <textarea
                name="reply"
                required
                maxLength={2000}
                placeholder="Write a reply…"
              />
            </label>
            <button className="button" disabled={replyBusy}>
              {replyBusy ? "Sending…" : "Send reply"} <ArrowUpRight size={15} />
            </button>
          </form>
        </Modal>
      )}
      {menuActivity && (
        <Modal
          open
          onClose={() => setMenuActivity(null)}
          title="Entry options"
          description="Keep your corner of Ludex comfortable."
        >
          <div className="menu-actions">
            <button
              onClick={() =>
                requireAccount(
                  () =>
                    void run(
                      () => client.blockUser(menuActivity.authorId),
                      "Account blocked",
                    ),
                )
              }
            >
              <LockSimple size={17} /> Block account
            </button>
            <button
              onClick={() =>
                requireAccount(
                  () =>
                    void run(
                      () =>
                        client.reportContent({
                          targetId: menuActivity.id,
                          reason: "spoiler",
                        }),
                      "Report submitted",
                    ),
                )
              }
            >
              <WarningCircle size={17} /> Report spoiler or problem
            </button>
          </div>
        </Modal>
      )}
      {session && (
        <TitleChat key={session.user.id} client={client}
          title={chat?.owner === session.user.id ? chat.title : null}
          onClose={() => setChat(null)} />
      )}
      <Modal
        open={connections}
        onClose={() => setConnections(false)}
        title="Imports & connections"
        description="Preview imports and confirm captures before they change your journal."
        wide
      >
        <Connections
          catalog={catalog}
          client={client}
          signedIn={Boolean(session)}
          sessionKey={session?.user.id ?? null}
          onSignIn={() => {
            setConnections(false);
            setAuth(true);
          }}
        />
      </Modal>
      <Modal
        open={!!companion && companion.user === session?.user.id}
        onClose={() => setCompanion(null)}
        title="Your companion"
        description="Ask about a title or choose what to play next. You approve any changes."
        wide
      >
        <Companion
          initialPrompt={companion?.prompt}
          key={session?.user.id ?? "guest"}
          client={client}
          signedIn={Boolean(session)}
          sessionKey={session?.user.id ?? null}
          onSignIn={() => {
            setCompanion(null);
            setAuth(true);
          }}
          onConfirmed={async () => {
            await data.refresh();
          }}
          onTitle={(titleId) => {
            setCompanion(null);
            const title = catalog.find((entry) => entry.id === titleId);
            if (title) openTitle(title);
            else
              void client
                .getTitle(titleId)
                .then(openTitle)
                .catch((error) => notify(error.message));
          }}
        />
      </Modal>
      <Modal
        open={notifications}
        onClose={() => setNotifications(false)}
        title="Notifications"
        description="Direct interactions come first. Ordinary progress stays in your feed."
      >
        {!session ? (
          <Empty
            title="No invitations yet"
            description="Sign in to see direct interactions."
          />
        ) : inboxOwner !== session.user.id ? (
          <p role="status">Checking invitations…</p>
        ) : inboxError ? (
          <p role="alert">{inboxError}</p>
        ) : inbox.length ? (
          <div className="activity-list">
            {inbox.map((item) => (
              <article key={item.id} className="journal-section">
                <small>{new Date(item.createdAt).toLocaleString()}</small>
                <h3>{item.body.title ?? item.kind.replaceAll("-", " ")}</h3>
                {item.body.planId ? (
                  <button
                    className="button secondary"
                    onClick={() => {
                      setNotifications(false);
                      go("plan", item.body.planId);
                    }}
                  >
                    Open shared plans <ArrowUpRight size={16} />
                  </button>
                ) : null}
              </article>
            ))}
          </div>
        ) : (
          <Empty
            title="You’re all caught up."
            description="Shared-plan invitations appear here. Ordinary progress stays in your feed."
          />
        )}
      </Modal>
      {reviewTitle && (
        <ReviewEditor
          title={reviewTitle}
          client={client}
          onClose={() => setReviewTitle(null)}
          onPublished={() => {
            notify("Your review is published.");
            void data.refresh();
          }}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={18} />
          <span>{toast}</span>
          {undo && undo.owner === session?.user.id && (toast === "Saved privately." || toast === "Journal entry saved.") && (
            <>
            <button className="text-button" onClick={() => talkAbout(undo.title)}>Talk about it</button>
            <button
              className="text-button"
              onClick={() =>
                void run(async () => {
                  const r = await client.correctProgress({
                    commandId: crypto.randomUUID(),
                    eventId: undo.eventId,
                    baseVersion:
                      library.find((i) => i.titleId === undo.titleId)
                        ?.version ?? undo.version,
                    retract: true,
                  });
                  if (r.status !== "accepted")
                    throw new Error("This log changed. Refresh before undo.");
                  setUndo(null);
                }, "Log undone")
              }
            >
              Undo log
            </button>
            </>
          )}
          <button
            aria-label="Dismiss notification"
            onClick={() => setToast("")}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
    </ArtworkEnabled>
  );
}
