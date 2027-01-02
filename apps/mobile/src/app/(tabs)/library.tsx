import React, { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, ScrollView, StyleSheet, View } from "react-native";
import { recommendBacklog, type CatalogHit, type LibraryItem } from "@ludex/domain";
import { router } from "expo-router";
import { Button, IconButton, Text } from "react-native-paper";
import { LinearGradient } from "expo-linear-gradient";
import { useLudex } from "../../state";
import { JournalBar, MotionPressable, Empty, JournalSearch, Art, styles, MediaFilters } from "../../ui";
import { colors, font, mediaAccent } from "../../theme";
import { JournalCalendar } from "../../features/JournalCalendar";

const shelves = [
  ["all", "All"],
  ["active", "In progress"],
  ["planned", "Watchlist"],
  ["completed", "Finished"],
  ["paused", "Paused"],
  ["owned", "Owned"],
  ["dropped", "Dropped"],
  ["archive", "Archive"],
] as const;
const sorts = ["Recent", "A–Z", "Top rated"] as const;
type Row = { title: CatalogHit; entry?: LibraryItem; reason?: string };

function progress(entry: LibraryItem, title: CatalogHit) {
  const run = entry.runs.at(-1);
  if (!run) return "";
  if (title.media === "show") {
    return [
      `${run.watchedEpisodeIds.length} watched`,
      run.skippedEpisodeIds.length ? `${run.skippedEpisodeIds.length} skipped` : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }
  if (title.media === "game") {
    return [run.minutes ? `${run.minutes} min` : "", run.storyCompleted ? "Story complete" : ""]
      .filter(Boolean)
      .join(" · ");
  }
  const count = entry.runs.filter((r) => r.movieViewed).length;
  return count > 1 ? `${count} viewings` : "";
}

function LibraryCard({ row: { title, entry, reason }, grid }: { row: Row; grid: boolean }) {
  const details = entry
    ? [
        shelves.find(([key]) => key === entry.state)?.[1],
        entry.owned && "Owned",
        entry.rating && `★ ${entry.rating}/10`,
      ]
        .filter(Boolean)
        .join(" · ")
    : title.genres?.slice(0, 2).join(" · ");
  const subtitle = reason || (entry && progress(entry, title));
  return (
    <View style={grid ? s.cover : s.list}>
      <View style={grid ? undefined : { flex: 1 }}>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel={[`Open ${title.title}, ${title.media}`, reason, details, !reason && subtitle]
            .filter(Boolean)
            .join(". ")}
          hitSlop={0}
          onPress={() => router.push({ pathname: "/title", params: { id: title.id } })}
          style={grid ? undefined : s.row}
        >
          <View style={grid ? undefined : { width: 66 }}>
            <Art title={title} borderRadius={14} />
          </View>
          <View style={grid ? { paddingTop: 7 } : { flex: 1 }}>
            <Text variant="titleMedium" numberOfLines={2}>
              {title.title}
            </Text>
            <Text style={styles.metadata}>
              {title.year ? `${title.year} · ` : ""}
              {title.media === "show" ? "Series" : title.media === "movie" ? "Film" : "Game"}
            </Text>
            {details ? (
              <Text style={[styles.metadata, { color: mediaAccent(title.media) }]}>{details}</Text>
            ) : null}
            {subtitle ? <Text style={styles.metadata}>{subtitle}</Text> : null}
          </View>
        </MotionPressable>
      </View>
      {entry && !entry.archived && (
        <IconButton
          icon="plus"
          mode="contained"
          iconColor={colors.pearl}
          containerColor={grid ? "#291932ee" : colors.raised}
          accessibilityLabel={`Log ${title.title}`}
          size={24}
          style={[s.log, grid && s.overlay]}
          onPress={() => router.push({ pathname: "/log", params: { id: title.id } })}
        />
      )}
    </View>
  );
}

export default function Library() {
  const { session } = useLudex();
  return <LibraryView key={session?.user.id ?? "guest"} />;
}

function LibraryView() {
  const { session, library, catalog, pending, store, refresh, loadPreview, setNotice } = useLudex();
  const [query, setQuery] = useState("");
  const [media, setMedia] = useState("all");
  const [filter, setFilter] = useState("all");
  const [density, setDensity] = useState("grid");
  const [sort, setSort] = useState<(typeof sorts)[number]>("Recent");
  const [panel, setPanel] = useState<"filters" | "diary" | "picks" | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const list = useRef<FlatList<Row>>(null);
  const grid = density === "grid";
  useEffect(() => {
    let current = true;
    store
      ?.draft<{ filter: string; density: string }>("library-view")
      .then((d) => {
        if (d && current) {
          if (shelves.some(([key]) => key === d.filter)) setFilter(d.filter);
          if (d.density === "list" || d.density === "grid") setDensity(d.density);
        }
      })
      .catch(() => {
        if (current) setNotice("Could not restore your library view.");
      });
    return () => {
      current = false;
    };
  }, [store]);
  const changeView = (shelf: string, layout = density) => {
    setFilter(shelf);
    setDensity(layout);
    void store
      ?.saveDraft("library-view", { filter: shelf, density: layout })
      .catch(() => setNotice("Could not save your library view."));
  };
  const search = query.trim().toLowerCase();
  const { picks, trainingCount } = useMemo(
    () => (panel === "picks" ? recommendBacklog(library, catalog) : { picks: [], trainingCount: 0 }),
    [library, catalog, panel],
  );
  const rows = useMemo<Row[]>(() => {
    const matches = (title: CatalogHit) =>
      (media === "all" || title.media === media) && title.title.toLowerCase().includes(search);
    if (!session) return catalog.filter(matches).map((title) => ({ title }));
    const byId = new Map(catalog.map((t) => [t.id, t]));
    const entries = library.flatMap((entry) => {
      const title = byId.get(entry.titleId);
      if (!title || !matches(title)) return [];
      const visible =
        filter === "archive"
          ? entry.archived
          : !entry.archived &&
            (filter === "all" || (filter === "owned" ? entry.owned : entry.state === filter));
      return visible ? [{ title, entry }] : [];
    });
    return entries.sort((a, b) => {
      if (sort === "A–Z") return a.title.title.localeCompare(b.title.title);
      if (sort === "Top rated") return (b.entry.rating ?? 0) - (a.entry.rating ?? 0);
      return (b.entry.updatedAt ?? "").localeCompare(a.entry.updatedAt ?? "");
    });
  }, [library, catalog, media, search, filter, sort, session]);
  const suggestions = picks
    .filter(
      ({ title }) =>
        (media === "all" || title.media === media) && title.title.toLowerCase().includes(search),
    )
    .slice(0, 3);
  const filtered = search || media !== "all" || filter !== "all";
  const clear = () => {
    setQuery("");
    setMedia("all");
    changeView("all");
    setPanel(null);
  };
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [filter, media, sort, search, panel]);

  return (
    <View style={styles.page}>
      <JournalBar title="Library" />
      <View style={[styles.toolbar, { marginHorizontal: 16 }]}>
        <JournalSearch
          placeholder={session ? "Search your journal" : "Search previews"}
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            setPanel(null);
          }}
        />
        <IconButton
          icon="tune-variant"
          size={24}
          style={styles.tool}
          accessibilityLabel="Library filters"
          accessibilityState={{ expanded: panel === "filters" }}
          iconColor={
            panel === "filters" || media !== "all" || sort !== "Recent" ? colors.lime : colors.pearl
          }
          onPress={() => setPanel(panel === "filters" ? null : "filters")}
        />
        <IconButton
          icon={grid ? "format-list-bulleted" : "view-grid-outline"}
          size={24}
          style={styles.tool}
          accessibilityLabel={grid ? "Show list" : "Show covers"}
          onPress={() => changeView(filter, grid ? "list" : "grid")}
        />
      </View>
      <FlatList
        ref={list}
        key={density}
        data={rows}
        keyExtractor={(row) => row.title.id}
        renderItem={({ item }) => <LibraryCard row={item} grid={grid} />}
        numColumns={grid ? 2 : 1}
        columnWrapperStyle={grid ? { justifyContent: "space-between" } : undefined}
        contentContainerStyle={[styles.content, { paddingBottom: 20 }]}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        refreshing={refreshing}
        onRefresh={async () => {
          setRefreshing(true);
          try {
            if (session) await refresh();
            else await loadPreview();
          } catch {
            setNotice("Could not refresh titles. Check your connection and retry.");
          } finally {
            setRefreshing(false);
          }
        }}
        ListHeaderComponent={
          <>
            {session ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 7, paddingVertical: 6 }}
              >
                {shelves.map(([value, label]) => (
                  <MotionPressable
                    key={value}
                    accessibilityLabel={label}
                    accessibilityRole="button"
                    hitSlop={0}
                    accessibilityState={{ selected: filter === value }}
                    onPress={() => {
                      changeView(value);
                      setPanel(null);
                    }}
                  >
                    <LinearGradient
                      style={s.pill}
                      colors={filter === value ? ["#fff1ff", "#dfb4f7"] : ["#432749", "#291932"]}
                    >
                      <Text
                        style={[
                          font.semibold,
                          { color: filter === value ? colors.ink : colors.pearl, fontSize: 13 },
                        ]}
                      >
                        {label}
                      </Text>
                    </LinearGradient>
                  </MotionPressable>
                ))}
              </ScrollView>
            ) : (
              <View style={s.row}>
                <Text style={[styles.metadata, { flex: 1 }]}>Browse now or sign in to save titles.</Text>
                <Button onPress={() => router.push("/auth")}>Sign in</Button>
              </View>
            )}
            {panel === "filters" && (
              <View style={s.glass}>
                <MediaFilters value={media} onChange={setMedia} />
                {session && (
                  <View style={s.wrap}>
                    {sorts.map((label) => (
                      <Button
                        key={label}
                        compact
                        mode={sort === label ? "contained" : "text"}
                        onPress={() => setSort(label)}
                      >
                        {label}
                      </Button>
                    ))}
                  </View>
                )}
                <Button onPress={() => setPanel(null)}>Show {rows.length} titles</Button>
              </View>
            )}
            {session && (
              <View style={s.row}>
                <Text style={[styles.metadata, { flex: 1 }]}>
                  {rows.length} {rows.length === 1 ? "title" : "titles"}
                  {media === "all" ? "" : ` · ${media}`}
                </Text>
                <Button
                  compact
                  icon="creation-outline"
                  accessibilityState={{ expanded: panel === "picks" }}
                  onPress={() => setPanel(panel === "picks" ? null : "picks")}
                >
                  Picks
                </Button>
                <Button
                  compact
                  icon="calendar-month-outline"
                  accessibilityState={{ expanded: panel === "diary" }}
                  onPress={() => setPanel(panel === "diary" ? null : "diary")}
                >
                  Diary
                </Button>
              </View>
            )}
            {session && panel === "diary" && <JournalCalendar />}
            {session && panel === "picks" && (
              <View style={s.glass}>
                <Text accessibilityRole="header" variant="titleMedium">
                  {trainingCount ? "Next up for you" : "From your backlog"}
                </Text>
                {suggestions.length ? (
                  suggestions.map(({ title, reason }) => (
                    <LibraryCard row={{ title, reason }} grid={false} key={title.id} />
                  ))
                ) : (
                  <Text style={styles.metadata}>
                    No matching picks. Try another filter or add titles to your watchlist.
                  </Text>
                )}
              </View>
            )}
            {pending.length > 0 && (
              <Button icon="sync" onPress={() => router.push("/settings")}>
                Review pending actions ({pending.length})
              </Button>
            )}
          </>
        }
        ListEmptyComponent={
          filtered ? (
            <View>
              <Empty
                title="No matching titles"
                text={search ? "Look in the full catalog or try another search." : "Try another filter."}
                label="Clear filters"
                action={clear}
              />
              {search ? (
                <Button
                  icon="magnify"
                  mode="contained"
                  onPress={() =>
                    router.push({
                      pathname: "/discover",
                      params: { q: query.trim(), media },
                    })
                  }
                >
                  Search all titles
                </Button>
              ) : null}
            </View>
          ) : (
            <Empty
              title={session ? "Your library is empty" : "Find your next favorite"}
              text="Explore films, series and games."
              label="Browse"
              action={() => router.push("/discover")}
            />
          )
        }
      />
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", gap: 10, alignItems: "center" },
  wrap: { flexDirection: "row", gap: 6, justifyContent: "center", flexWrap: "wrap" },
  pill: {
    minHeight: 44,
    paddingHorizontal: 15,
    borderRadius: 22,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#ffecff29",
    borderTopColor: "#ffecff66",
  },
  list: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    marginVertical: 4,
    padding: 8,
    backgroundColor: "#4b2c523d",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#ffecff1a",
    borderTopColor: "#ffecff3d",
  },
  log: { margin: 0, borderWidth: 1, borderColor: "#ffecff40", borderTopColor: "#ffecff77" },
  overlay: { position: "absolute", top: 6, right: 6 },
  cover: { width: "48%", marginVertical: 9 },
  glass: {
    marginVertical: 8,
    padding: 12,
    borderRadius: 24,
    backgroundColor: "#4b2c524d",
    borderWidth: 1,
    borderColor: colors.outline,
    borderTopColor: "#f6d9ff77",
  },
});
