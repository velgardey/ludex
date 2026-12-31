import React, { useEffect, useMemo, useState } from "react";
import { View, Pressable, ScrollView } from "react-native";
import { recommendBacklog } from "@ludex/domain";
import { router } from "expo-router";
import {
  Searchbar,
  Text,
  Chip,
  Button,
  SegmentedButtons,
} from "react-native-paper";
import { useLudex } from "../../state";
import {
  Page,
  MotionPressable,
  Empty,
  LogButton,
  Art,
  styles,
  MediaFilters,
} from "../../ui";
import { colors, mediaAccent } from "../../theme";
import { JournalCalendar } from "../../features/JournalCalendar";
export default function Library() {
  const { session, library, catalog, pending, store, refresh } = useLudex();
  const [query, setQuery] = useState("");
  const [media, setMedia] = useState("all");
  const [filter, setFilter] = useState("all");
  const [density, setDensity] = useState("list");
  const [showDiary, setShowDiary] = useState(false);
  useEffect(() => {
    store
      ?.draft<{ filter: string; density: string }>("library-view")
      .then((d) => {
        if (d) {
          setFilter(d.filter);
          setDensity(d.density);
        }
      });
  }, [store]);
  const byId = useMemo(() => new Map(catalog.map((t) => [t.id, t])), [catalog]);
  const { picks, trainingCount } = useMemo(
    () => recommendBacklog(library, catalog),
    [library, catalog],
  );
  const search = query.trim().toLowerCase();
  const suggestions = session && !search && (filter === "all" || filter === "planned")
    ? picks.filter(({ title }) => media === "all" || title.media === media).slice(0, 3)
    : [];
  const items = library.filter((i) => {
    const t = byId.get(i.titleId);
    return (
      t &&
      (media === "all" || t.media === media) &&
      t.title.toLowerCase().includes(search) &&
      (filter === "all"
        ? !i.archived
        : filter === "owned"
          ? !i.archived && i.owned
          : filter === "archive"
            ? i.archived
            : !i.archived && i.state === "planned")
    );
  });
  return (
    <View style={{ flex: 1 }}>
      <Page title="Library" refresh={() => refresh()}>
        <Searchbar
          accessibilityLabel="Search your journal"
          placeholder="Search your journal"
          value={query}
          onChangeText={setQuery}
          style={styles.search}
        />
        <MediaFilters value={media} onChange={setMedia} />
        <Button icon="calendar-month-outline" onPress={() => setShowDiary((value) => !value)} accessibilityState={{ expanded: showDiary }}>
          {showDiary ? "Hide diary and stats" : "Diary and stats"}
        </Button>
        {showDiary ? <JournalCalendar /> : null}
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: 8,
            marginBottom: 18,
          }}
        >
          {[
            ["all", "Journal"],
            ["planned", "Wishlist / backlog"],
            ["owned", "Owned"],
            ["archive", "Archive"],
          ].map(([v, label]) => (
            <Chip
              key={v}
              selected={filter === v}
              onPress={() => {
                setFilter(v);
                void store?.saveDraft("library-view", { filter: v, density });
              }}
            >
              {label}
            </Chip>
          ))}
        </View>
        {suggestions.length > 0 && (
          <View style={{ marginBottom: 20 }}>
            <Text accessibilityRole="header" variant="titleLarge">
              {trainingCount ? "Next up for you" : "From your backlog"}
            </Text>
            <Text style={[styles.metadata, { marginVertical: 8 }]}>
              {trainingCount
                ? `Ranked on this device using ${trainingCount} ${trainingCount === 1 ? "title" : "titles"} you rated, liked or finished.`
                : "Rate or finish a title to personalize your picks."}
            </Text>
            <ScrollView
              key={media}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 12, paddingVertical: 4 }}
            >
              {suggestions.map(({ title, reason }) => (
                <MotionPressable
                  key={title.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${title.title}, ${title.media}. ${reason}`}
                  hitSlop={0}
                  onPress={() => router.push({ pathname: "/title", params: { id: title.id } })}
                  style={{
                    width: 200,
                    flex: 1,
                    gap: 5,
                    padding: 14,
                    borderRadius: 12,
                    backgroundColor: colors.surface,
                    borderTopWidth: 2,
                    borderColor: mediaAccent(title.media),
                  }}
                >
                  <Text variant="titleMedium">{title.title}</Text>
                  <Text style={styles.metadata}>{reason}</Text>
                </MotionPressable>
              ))}
            </ScrollView>
          </View>
        )}
        <SegmentedButtons
          value={density}
          onValueChange={(v) => {
            setDensity(v);
            void store?.saveDraft("library-view", { filter, density: v });
          }}
          buttons={[
            { value: "list", label: "List", icon: "format-list-bulleted" },
            { value: "grid", label: "Covers", icon: "view-grid-outline" },
          ]}
          style={{ marginBottom: 24 }}
        />
        {pending.length ? (
          <View
            style={{
              padding: 14,
              backgroundColor: colors.surface,
              borderRadius: 6,
              marginBottom: 24,
            }}
          >
            <Text variant="titleMedium">
              {pending.length} pending journal action
              {pending.length === 1 ? "" : "s"}
            </Text>
            <Text style={styles.metadata}>
              Saved on this device. Reconnect to sync; conflicts need your
              review.
            </Text>
            <Button onPress={() => router.push("/settings")}>
              Review pending actions
            </Button>
          </View>
        ) : null}
        <View
          style={
            density === "grid"
              ? { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 22 }
              : undefined
          }
        >
          {items.map((i) => {
            const t = byId.get(i.titleId)!;
            const run = i.runs.at(-1);
            return (
              <Pressable
                key={i.titleId}
                accessibilityRole="button"
                onPress={() =>
                  router.push({ pathname: "/title", params: { id: t.id } })
                }
                style={
                  density === "grid"
                    ? { width: "48%" }
                    : {
                        flexDirection: "row",
                        gap: 16,
                        paddingBottom: 20,
                        marginBottom: 20,
                        borderBottomWidth: 1,
                        borderColor: colors.outline,
                      }
                }
              >
                <View style={density === "grid" ? undefined : { width: 76 }}>
                  <Art title={t} />
                </View>
                <View style={{ flex: 1, paddingTop: 8 }}>
                  <Text variant="titleLarge">{t.title}</Text>
                  <Text style={styles.metadata}>
                    {t.year ? `${t.year} · ` : ""}{t.media}
                  </Text>
                  <Text style={{ color: colors.copper, marginTop: 8 }}>
                    {i.state}
                    {i.owned ? " · owned" : ""}
                    {i.rating ? ` · ${i.rating}/10` : ""}
                  </Text>
                  {run ? (
                    <Text style={styles.metadata}>
                      {t.media === "show"
                        ? `${run.watchedEpisodeIds.length} watched · ${run.skippedEpisodeIds.length} skipped`
                        : t.media === "game"
                          ? `${run.minutes} recorded minutes${run.storyCompleted ? " · story completed" : ""}`
                          : `${i.runs.filter((r) => r.movieViewed).length} viewings`}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
        {!session ? (
          <Empty
            title="Your library"
            text="Sign in to keep your library and offline drafts."
            action={() => router.push("/auth")}
            label="Sign in"
          />
        ) : !items.length && library.length && (search || media !== "all" || filter !== "all") ? (
          <Empty
            title="No matching titles"
            text="Try another search or show your full journal."
            action={() => {
              setQuery("");
              setMedia("all");
              setFilter("all");
              void store?.saveDraft("library-view", { filter: "all", density });
            }}
            label="Clear filters"
          />
        ) : !items.length ? (
          <Empty
            title="Your library is empty"
            text="Save a title for later or log the last thing you watched or played."
            action={() => router.push("/log")}
            label="Log a title"
          />
        ) : null}
      </Page>
      <LogButton />
    </View>
  );
}
