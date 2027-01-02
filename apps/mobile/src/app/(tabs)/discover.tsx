import React, { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, ScrollView, useWindowDimensions, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  ActivityIndicator,
  Avatar,
  Button,
  Chip,
  IconButton,
  Text,
  TextInput,
} from "react-native-paper";
import type { DiscoveredUser } from "@ludex/client";
import { genreId, genres, type CatalogHit } from "@ludex/domain";
import {
  browseRequest,
  type Filters,
  initial,
  validate,
  visibleTitles,
} from "../../features/browse";
import { useLudex } from "../../state";
import { colors, font } from "../../theme";
import {
  Art,
  Empty,
  JournalBar,
  JournalSearch,
  MediaFilters,
  MotionPressable,
  styles,
} from "../../ui";

type Saved = Filters & { name: string };
const key = "discover-saved-filters";

export default function Discover() {
  const { session } = useLudex();
  const params = useLocalSearchParams<{
    media?: string;
    genre?: string;
    actor?: string;
    director?: string;
    creator?: string;
    people?: string;
    q?: string;
  }>();
  const { media, actor = "", director = "", creator = "", people } = params;
  const format =
    media === "movie" || media === "show" || media === "game" ? media : "all";
  const genre =
    format !== "all" && typeof params.genre === "string"
      ? genreId(format, params.genre)
      : undefined;
  const start: Filters = {
    ...initial,
    query: params.q ?? "",
    media: format,
    genre: genre ? [genre] : [],
    roleQuery: { actor, director, creator },
  };
  return (
    <Browse
      key={JSON.stringify([session?.user.id, start, people])}
      start={start}
      peopleFirst={people === "1"}
    />
  );
}

function Browse({
  start,
  peopleFirst,
}: {
  start: Filters;
  peopleFirst: boolean;
}) {
  const { client, session, preview, settings, library, store, setNotice } =
    useLudex();
  const [filters, setFilters] = useState(start);
  const [draft, setDraft] = useState<Filters>();
  const [saved, setSaved] = useState<Saved[]>([]);
  const [people, setPeople] = useState(peopleFirst);
  const titleSearch = useRef<Filters>(peopleFirst ? initial : start);
  const peopleSearch = useRef<Filters>(peopleFirst ? start : initial);
  const [users, setUsers] = useState<DiscoveredUser[]>([]);
  const [hits, setHits] = useState<CatalogHit[]>([]);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const { width, fontScale } = useWindowDimensions();
  const columns = Math.max(
    2,
    Math.min(6, Math.floor((width - 22) / (153 * Math.max(1, fontScale)))),
  );
  const list = useRef<FlatList<CatalogHit>>(null);
  const region = String(settings.region ?? "US");
  const query = filters.query.trim();
  useEffect(() => {
    let active = true;
    store
      ?.draft<Saved[]>(key)
      .then((rows) => {
        if (rows && active) setSaved(rows);
      })
      .catch(() => setNotice("Could not read saved filters."));
    return () => {
      active = false;
    };
  }, [store, setNotice]);

  // Cancel obsolete pages when a search, filter or account changes.
  useEffect(() => {
    let active = true;
    const timer = setTimeout(
      async () => {
        try {
          if (people) {
            const found =
              preview?.users ??
              (session ? await client.discoverUsers(query) : []);
            if (active)
              setUsers(found.filter((u) => u.id !== session?.user.id));
          } else {
            const result =
              filters.media !== "all" && !query
                ? await client.browseCatalog(
                    browseRequest(filters, region, page),
                  )
                : {
                    hits: await client.searchCatalog({
                      text: query,
                      media:
                        filters.media === "all" ? undefined : filters.media,
                      region,
                    }),
                    hasMore: false,
                  };
            if (!active) return;
            setHits((previous) =>
              page === 1
                ? result.hits
                : [
                    ...new Map(
                      [...previous, ...result.hits].map((t) => [t.id, t]),
                    ).values(),
                  ],
            );
            setMore(result.hasMore);
          }
        } catch {
          if (active) setFailed(true);
        } finally {
          if (active) setLoading(false);
        }
      },
      query ? 260 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [client, filters, query, region, session, preview, people, page, retry]);

  const visible = useMemo(
    () =>
      visibleTitles(
        hits,
        filters,
        new Set(library.filter((i) => !i.archived).map((i) => i.titleId)),
        new Set(
          library.filter((i) => i.state === "completed").map((i) => i.titleId),
        ),
      ),
    [hits, filters, library],
  );
  function apply(next: Filters) {
    list.current?.scrollToOffset({ offset: 0, animated: false });
    setDraft(undefined);
    setLoading(true);
    setFailed(false);
    setPage(1);
    setMore(false);
    setHits([]);
    setUsers([]);
    setFilters({ ...next });
  }
  const hasFilters = !!(
    filters.genre.length ||
    filters.excludeGenre.length ||
    filters.yearFrom ||
    filters.yearTo ||
    filters.minRating ||
    filters.status ||
    filters.sort !== "popular" ||
    filters.watchedExcluded ||
    filters.ownedExcluded ||
    Object.values(filters.roleQuery).some(Boolean)
  );
  const role = Object.values(filters.roleQuery).filter(Boolean).join(", ");
  const status = filters.status;
  const genreLabel =
    filters.media === "all"
      ? ""
      : Object.entries(genres[filters.media])
          .filter(([, id]) => filters.genre.includes(id))
          .map(([name]) => name)
          .join(", ");
  const feedback = loading ? (
    <ActivityIndicator
      style={{ margin: 18 }}
      accessibilityLabel="Loading results"
    />
  ) : failed ? (
    <Button
      onPress={() => {
        setLoading(true);
        setFailed(false);
        setRetry((n) => n + 1);
      }}
    >
      Could not load results · Retry
    </Button>
  ) : null;
  return (
    <View style={styles.page}>
      <JournalBar title="Browse" />
      <View style={{ paddingHorizontal: 16 }}>
        <View style={styles.toolbar}>
          <JournalSearch
            value={filters.query}
            placeholder={people ? "Find people" : "Search titles"}
            onChangeText={(query) =>
              apply({
                ...filters,
                query,
                ...(query.trim()
                  ? { roleQuery: initial.roleQuery, status: undefined }
                  : {}),
              })
            }
          />
          {!people && (
            <IconButton
              style={styles.tool}
              icon="tune-variant"
              accessibilityLabel="Filters and sorting"
              accessibilityState={{ expanded: !!draft }}
              iconColor={hasFilters || draft ? colors.lime : colors.pearl}
              onPress={() => setDraft(draft ? undefined : filters)}
            />
          )}
          <IconButton
            style={styles.tool}
            icon={people ? "movie-open-outline" : "account-multiple-outline"}
            accessibilityLabel={people ? "Browse titles" : "Find people"}
            onPress={() => {
              if (people) peopleSearch.current = filters;
              else titleSearch.current = filters;
              setPeople(!people);
              apply(people ? titleSearch.current : peopleSearch.current);
            }}
          />
        </View>
        {!people && (
          <MediaFilters
            value={(draft ?? filters).media}
            onChange={(value) => {
              if (value === (draft ?? filters).media) return;
              (draft ? setDraft : apply)({
                ...(draft ?? filters),
                media: value as Filters["media"],
                genre: [],
                excludeGenre: [],
                status: undefined,
                roleQuery: initial.roleQuery,
              });
            }}
          />
        )}
        {hasFilters && !people && !draft && (
          <Chip
            style={{
              alignSelf: "flex-start",
              maxWidth: "100%",
              marginBottom: 8,
            }}
            onPress={() => setDraft(filters)}
            onClose={() =>
              apply({ ...initial, media: filters.media, query: filters.query })
            }
          >
            {role || status || genreLabel || "Filters active"}
          </Chip>
        )}
      </View>
      {draft ? (
        <FilterPanel
          value={draft}
          change={setDraft}
          apply={apply}
          saved={saved}
          save={
            store
              ? async () => {
                  const name =
                    draft.query.trim() ||
                    [
                      draft.media,
                      draft.status,
                      draft.roleQuery.actor ||
                        draft.roleQuery.director ||
                        draft.roleQuery.creator,
                      draft.yearFrom,
                      draft.sort,
                    ]
                      .filter(Boolean)
                      .join(" · ");
                  const next = [...saved, { ...draft, name }].slice(-8);
                  try {
                    await store.saveDraft(key, next);
                    setSaved(next);
                    setNotice("Filter saved");
                  } catch {
                    setNotice("Could not save this filter.");
                  }
                }
              : undefined
          }
        />
      ) : people ? (
        <FlatList
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.content}
          data={users}
          keyExtractor={(u) => u.id}
          ListHeaderComponent={
            <Text variant="titleMedium" style={{ marginVertical: 14 }}>
              People to follow
            </Text>
          }
          ListEmptyComponent={
            feedback ??
            (!session && !preview ? (
              <Empty
                title="Find friends"
                text="Sign in to follow friends and see their activity."
                action={() => router.push("/auth")}
                label="Sign in"
              />
            ) : (
              <Text>No people found.</Text>
            ))
          }
          renderItem={({ item: u }) => (
            <View style={[styles.row, { marginBottom: 12 }]}>
              <Avatar.Text
                size={42}
                label={u.displayName.slice(0, 1)}
                style={{ backgroundColor: colors.orchid }}
              />
              <Button
                compact
                style={{ flex: 1 }}
                textColor={colors.pearl}
                onPress={() =>
                  router.push({ pathname: "/profile", params: { id: u.id } })
                }
              >
                {u.displayName}
              </Button>
              <Button
                mode="outlined"
                onPress={async () => {
                  if (!session || preview) return router.push("/auth");
                  const following = !u.viewerStatus?.following;
                  try {
                    await client.follow(u.id, following);
                    setUsers((rows) =>
                      rows.map((row) =>
                        row.id !== u.id
                          ? row
                          : {
                              ...row,
                              viewerStatus: {
                                followers: 0,
                                followingCount: 0,
                                friendship: null,
                                ...row.viewerStatus,
                                following,
                              },
                            },
                      ),
                    );
                  } catch {
                    setNotice("Could not update following.");
                  }
                }}
              >
                {u.viewerStatus?.following ? "Following" : "Follow"}
              </Button>
            </View>
          )}
        />
      ) : (
        <FlatList
          key={columns}
          ref={list}
          data={visible}
          numColumns={columns}
          keyExtractor={(t) => t.id}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 11, paddingBottom: 20 }}
          renderItem={({ item: t }) => (
            <View
              style={{
                width: `${100 / columns}%`,
                padding: 5,
                marginBottom: 10,
              }}
            >
              <MotionPressable
                hitSlop={0}
                accessibilityRole="button"
                accessibilityLabel={`Open ${t.title}, ${t.year ?? t.media}`}
                onPress={() =>
                  router.push({ pathname: "/title", params: { id: t.id } })
                }
              >
                <Art title={t} borderRadius={14} />
                <Text
                  numberOfLines={2}
                  style={[styles.coverTitle, { fontSize: 13 }]}
                >
                  {t.title}
                </Text>
                <Text style={styles.metadata}>
                  {[
                    t.year,
                    t.rating != null ? `★ ${t.rating.toFixed(1)}` : t.media,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </MotionPressable>
            </View>
          )}
          ListEmptyComponent={
            !feedback && !more ? (
              <Empty
                title="No matches"
                text="Try a different title or widen the filters."
                action={() => apply(initial)}
                label="Reset search"
              />
            ) : null
          }
          ListFooterComponent={
            feedback ??
            (more ? (
              <Button
                onPress={() => {
                  setLoading(true);
                  setPage((p) => p + 1);
                }}
              >
                Load more
              </Button>
            ) : null)
          }
        />
      )}
    </View>
  );
}

function FilterPanel({
  value: f,
  change,
  apply,
  saved,
  save,
}: {
  value: Filters;
  change: (next: Filters) => void;
  apply: (next: Filters) => void;
  saved: Saved[];
  save?: () => Promise<void>;
}) {
  const patch = (update: Partial<Filters>) => change({ ...f, ...update });
  const error = validate(f);
  const statuses =
    f.media === "show"
      ? (["ongoing", "finished"] as const)
      : (["released", "upcoming"] as const);
  const genreOptions = f.media === "all" ? [] : Object.entries(genres[f.media]);
  const [exclude, setExclude] = useState(false);
  const field = exclude ? "excludeGenre" : "genre";
  const other = exclude ? "genre" : "excludeGenre";
  const label = { ...font.semibold, color: colors.pearl, marginTop: 10 };
  const wrap = {
    flexDirection: "row" as const,
    flexWrap: "wrap" as const,
    gap: 6,
  };
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "#2E1C38",
        borderTopLeftRadius: 26,
        borderTopRightRadius: 26,
        borderTopWidth: 1,
        borderColor: "#F3DFFF55",
      }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 10 }}
      >
        {!!saved.length && (
          <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
            {saved.map(({ name, ...entry }, i) => (
              <Chip
                key={i}
                icon="bookmark-outline"
                onPress={() => apply(entry)}
              >
                {name}
              </Chip>
            ))}
          </ScrollView>
        )}
        <Text style={label}>Sort by</Text>
        <View style={wrap}>
          {(["popular", "rating", "newest", "oldest", "title"] as const).map(
            (sort) => (
              <Chip
                key={sort}
                selected={sort === f.sort}
                onPress={() => patch({ sort })}
              >
                {sort[0].toUpperCase() + sort.slice(1)}
              </Chip>
            ),
          )}
        </View>
        <View style={wrap}>
          <Chip
            selected={f.watchedExcluded}
            onPress={() => patch({ watchedExcluded: !f.watchedExcluded })}
          >
            Hide finished
          </Chip>
          <Chip
            selected={f.ownedExcluded}
            onPress={() => patch({ ownedExcluded: !f.ownedExcluded })}
          >
            Hide saved
          </Chip>
        </View>
        {f.media === "all" ? (
          <Text style={styles.metadata}>
            Choose Films, TV or Games above for genres and release filters.
          </Text>
        ) : (
          <>
            {!f.query.trim() && (
              <View style={wrap}>
                {statuses.map((status) => (
                  <Chip
                    key={status}
                    selected={status === f.status}
                    onPress={() =>
                      patch({
                        status: f.status === status ? undefined : status,
                      })
                    }
                  >
                    {status[0].toUpperCase() + status.slice(1)}
                  </Chip>
                ))}
              </View>
            )}
            <View style={wrap}>
              <Button
                compact
                mode={!exclude ? "contained" : "text"}
                onPress={() => setExclude(false)}
              >
                Include ({f.genre.length})
              </Button>
              <Button
                compact
                mode={exclude ? "contained" : "text"}
                onPress={() => setExclude(true)}
              >
                Exclude ({f.excludeGenre.length})
              </Button>
            </View>
            <View style={wrap}>
              {genreOptions.map(([name, id]) => (
                <Chip
                  key={name}
                  selected={f[field].includes(id)}
                  onPress={() =>
                    patch({
                      [field]: f[field].includes(id)
                        ? f[field].filter((x) => x !== id)
                        : [...f[field], id],
                      [other]: f[other].filter((x) => x !== id),
                    })
                  }
                >
                  {name}
                </Chip>
              ))}
            </View>
          </>
        )}
        <View style={wrap}>
          {(["yearFrom", "yearTo", "minRating"] as const).map((key, index) => (
            <TextInput
              mode="outlined"
              style={{ flex: 1, minWidth: 96 }}
              key={key}
              keyboardType={index === 2 ? "decimal-pad" : "number-pad"}
              label={["From", "To", "Rating ≥"][index]}
              value={f[key]}
              onChangeText={(text) => patch({ [key]: text.replace(",", ".") })}
            />
          ))}
        </View>
        {!f.query.trim() &&
          (f.media === "show" || f.media === "movie") &&
          (["actor", f.media === "show" ? "creator" : "director"] as const).map(
            (key) => (
              <TextInput
                key={key}
                mode="outlined"
                maxLength={120}
                label={key[0].toUpperCase() + key.slice(1)}
                value={f.roleQuery[key]}
                onChangeText={(text) =>
                  patch({ roleQuery: { ...f.roleQuery, [key]: text } })
                }
              />
            ),
          )}
        {error && (
          <Text accessibilityRole="alert" style={{ color: colors.error }}>
            {error}
          </Text>
        )}
      </ScrollView>
      <View style={[wrap, { padding: 12, justifyContent: "space-between" }]}>
        <Button compact onPress={() => change({ ...initial, media: f.media })}>
          Reset
        </Button>
        {save && (
          <Button compact disabled={!!error} onPress={save}>
            Save filter
          </Button>
        )}
        <Button mode="contained" disabled={!!error} onPress={() => apply(f)}>
          Show titles
        </Button>
      </View>
    </View>
  );
}
