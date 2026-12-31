import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Searchbar, Text, Button, Avatar, Chip, TextInput, Menu } from "react-native-paper";
import type { User, CatalogHit, BrowseQuery } from "@ludex/domain";
import { genres as genreChoices } from "@ludex/domain";
import { colors, font } from "../../theme";
import { useLudex } from "../../state";
import { Page, Cover, MediaFilters, styles, LogButton } from "../../ui";

const sorts = ["popular", "rating", "newest", "oldest", "title"] as const;
export default function Discover() {
  const params = useLocalSearchParams<{ media?: string; actor?: string; director?: string; creator?: string }>();
  const { catalog, session, preview, client, setNotice, library, settings, store } = useLudex();
  const [query, setQuery] = useState("");
  const [media, setMedia] = useState(params.media ?? "all");
  const [users, setUsers] = useState<User[]>([]);
  const [hits, setHits] = useState<CatalogHit[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [genre, setGenre] = useState<number[]>([]);
  const [excludeGenre, setExcludeGenre] = useState<number[]>([]);
  const [watchedExcluded, setWatchedExcluded] = useState(false);
  const [ownedExcluded, setOwnedExcluded] = useState(false);
  const [sort, setSort] = useState<BrowseQuery["sort"]>("popular");
  const [yearFrom, setYearFrom] = useState("");
  const [yearTo, setYearTo] = useState("");
  const [minRating, setMinRating] = useState("");
  const [advanced, setAdvanced] = useState(false);
  const [roleQuery, setRoleQuery] = useState({ actor: params.actor ?? "", director: params.director ?? "", creator: params.creator ?? "" });
  const [sortMenu, setSortMenu] = useState(false);
  const [savedMenu, setSavedMenu] = useState(false);
  const [savedFilters, setSavedFilters] = useState<Array<{ name: string; media: string; query: string; sort: BrowseQuery["sort"]; genre: number[]; excludeGenre: number[]; yearFrom: string; yearTo: string; minRating: string; watchedExcluded: boolean; ownedExcluded: boolean; roleQuery: typeof roleQuery }>>([]);
  const activeMedia = media === "all" ? "movie" : media;
  const savedIds = useMemo(() => new Set(library.filter((item) => !item.archived).map((item) => item.titleId)), [library]);
  const watchedIds = useMemo(() => new Set(library.filter((item) => item.state === "completed").map((item) => item.titleId)), [library]);
  useEffect(() => { store?.draft<typeof savedFilters>("discover-saved-filters").then((value) => { if (value) setSavedFilters(value); }); }, [store]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        if (query.trim()) {
          const found = await client.searchCatalog({ text: query.trim(), media: media === "all" ? undefined : media, region: String(settings.region ?? "US") });
          if (active) { setHits(found); setHasMore(false); setPage(1); }
        } else if (media !== "all") {
          const result = await client.browseCatalog({ media: activeMedia as BrowseQuery["media"], page: 1, sort, genre, yearFrom: Number(yearFrom) || undefined, yearTo: Number(yearTo) || undefined, minRating: Number(minRating) || undefined, ...roleQuery });
          if (active) { setHits(result.hits); setHasMore(result.hasMore); setPage(1); }
        } else {
          const found = await client.searchCatalog({ region: String(settings.region ?? "US") });
          if (active) { setHits(found); setHasMore(false); setPage(1); }
        }
      } catch (error) { if (active) setNotice(String(error)); }
      finally { if (active) setLoading(false); }
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [query, media, sort, genre, yearFrom, yearTo, minRating, roleQuery, client, setNotice, settings.region, activeMedia]);
  useEffect(() => {
    if (preview) { setUsers(preview.users); return; }
    if (!session) return;
    const t = setTimeout(() => client.discoverUsers(query).then(setUsers).catch((e) => setNotice(String(e))), 250);
    return () => clearTimeout(t);
  }, [query, session, preview, client, setNotice]);

  const loadMore = async () => {
    if (loading || query.trim() || media === "all") return;
    setLoading(true);
    try {
      const nextPage = page + 1;
      const result = await client.browseCatalog({ media: activeMedia as BrowseQuery["media"], page: nextPage, sort, genre, yearFrom: Number(yearFrom) || undefined, yearTo: Number(yearTo) || undefined, minRating: Number(minRating) || undefined, ...roleQuery });
      setHits((current) => [...current, ...result.hits.filter((hit) => !current.some((old) => old.id === hit.id))]);
      setPage(nextPage); setHasMore(result.hasMore);
    } catch (error) { setNotice(String(error)); }
    finally { setLoading(false); }
  };
  const reset = () => { setQuery(""); setMedia("all"); setGenre([]); setExcludeGenre([]); setWatchedExcluded(false); setOwnedExcluded(false); setSort("popular"); setYearFrom(""); setYearTo(""); setMinRating(""); setRoleQuery({ actor: "", director: "", creator: "" }); };
  const saveFilters = async () => {
    const name = query.trim() || `${media === "all" ? "All media" : media} · ${genre.length + excludeGenre.length ? "genres" : sort}`;
    const next = [...savedFilters.filter((item) => item.name !== name), { name, media, query, sort, genre, excludeGenre, yearFrom, yearTo, minRating, watchedExcluded, ownedExcluded, roleQuery }].slice(-8);
    setSavedFilters(next);
    await store?.saveDraft("discover-saved-filters", next);
    setNotice(`Saved filter: ${name}`);
  };
  const visible = hits.filter((hit) => !(watchedExcluded && watchedIds.has(hit.id)) && !(ownedExcluded && savedIds.has(hit.id)) && (!genre.length || genre.some((id) => hit.genres?.some((name) => genreChoices[hit.media][name] === id))) && !excludeGenre.some((id) => hit.genres?.some((name) => genreChoices[hit.media][name] === id)));

  return (
    <View style={{ flex: 1 }}>
      <Page title="Discover">
        <Searchbar value={query} onChangeText={setQuery} placeholder="Titles and people" style={styles.search} />
        <MediaFilters value={media} onChange={(value) => { setMedia(value); setGenre([]); setExcludeGenre([]); }} />
        <View style={discoverStyles.controls}>
          <Menu visible={sortMenu} onDismiss={() => setSortMenu(false)} anchor={<Button mode="outlined" onPress={() => setSortMenu(true)}>Sort: {sort}</Button>}>
            {sorts.map((value) => <Menu.Item key={value} title={value[0].toUpperCase() + value.slice(1)} onPress={() => { setSortMenu(false); setSort(value); }} />)}
          </Menu>
          <Button onPress={() => setAdvanced((value) => !value)}>{advanced ? "Hide filters" : "More filters"}</Button>
          <Button onPress={reset}>Clear</Button>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 8, marginBottom: 8 }}>
          <Button compact onPress={() => void saveFilters()}>Save filter</Button>
          <Menu visible={savedMenu} onDismiss={() => setSavedMenu(false)} anchor={<Button compact disabled={!savedFilters.length} onPress={() => setSavedMenu(true)}>Saved filters</Button>}>
            {savedFilters.map((saved, index) => <Menu.Item key={`${saved.name}-${index}`} title={saved.name} onPress={() => { setMedia(saved.media); setQuery(saved.query); setSort(saved.sort); setGenre(saved.genre); setExcludeGenre(saved.excludeGenre); setYearFrom(saved.yearFrom); setYearTo(saved.yearTo); setMinRating(saved.minRating); setWatchedExcluded(saved.watchedExcluded); setOwnedExcluded(saved.ownedExcluded); setRoleQuery(saved.roleQuery); setSavedMenu(false); }} />)}
          </Menu>
        </View>
        {media !== "all" && <>
          <Text style={discoverStyles.filterLabel}>Include genres</Text>
          <View style={discoverStyles.chips}>{Object.entries(genreChoices[activeMedia as BrowseQuery["media"]] ?? {}).map(([name, id]) => <Chip key={name} selected={genre.includes(id)} onPress={() => setGenre((old) => old.includes(id) ? old.filter((entry) => entry !== id) : [...old, id])}>{name}</Chip>)}</View>
          <Text style={discoverStyles.filterLabel}>Exclude genres</Text>
          <View style={discoverStyles.chips}>{Object.entries(genreChoices[activeMedia as BrowseQuery["media"]] ?? {}).map(([name, id]) => <Chip key={name} selected={excludeGenre.includes(id)} onPress={() => setExcludeGenre((old) => old.includes(id) ? old.filter((entry) => entry !== id) : [...old, id])}>{name}</Chip>)}</View>
        </>}
        {advanced && <View style={discoverStyles.advanced}>
          <TextInput label="From year" keyboardType="number-pad" value={yearFrom} onChangeText={setYearFrom} style={discoverStyles.input} />
          <TextInput label="To year" keyboardType="number-pad" value={yearTo} onChangeText={setYearTo} style={discoverStyles.input} />
          <TextInput label="Minimum rating" keyboardType="decimal-pad" value={minRating} onChangeText={setMinRating} style={discoverStyles.input} />
          {media !== "all" && <>
            <TextInput label="Actor" value={roleQuery.actor} onChangeText={(actor) => setRoleQuery((old) => ({ ...old, actor }))} style={discoverStyles.input} />
            {activeMedia === "show" ? <TextInput label="Creator" value={roleQuery.creator} onChangeText={(creator) => setRoleQuery((old) => ({ ...old, creator }))} style={discoverStyles.input} /> : activeMedia === "movie" ? <TextInput label="Director" value={roleQuery.director} onChangeText={(director) => setRoleQuery((old) => ({ ...old, director }))} style={discoverStyles.input} /> : null}
          </>}
          <Chip selected={watchedExcluded} onPress={() => setWatchedExcluded((value) => !value)}>Exclude completed</Chip>
          <Chip selected={ownedExcluded} onPress={() => setOwnedExcluded((value) => !value)}>Exclude in library</Chip>
        </View>}
        <Text variant="titleMedium" style={discoverStyles.catalogTitle}>Catalog</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={discoverStyles.catalog}>
          {(visible.length ? visible : media === "all" && !query && !hits.length ? catalog : []).map((t) => <Cover key={t.id} title={t} width={108} />)}
        </ScrollView>
        {loading ? <Text style={styles.metadata}>Loading titles…</Text> : null}
        {!loading && !visible.length ? <Text style={styles.metadata}>No matches. Clear a filter or widen the range.</Text> : null}
        {hasMore && <Button disabled={loading} onPress={loadMore}>Load more</Button>}
        <View style={discoverStyles.peopleSection}>
          <Text variant="headlineSmall" style={discoverStyles.peopleTitle}>People to follow</Text>
          {users.filter((u) => u.id !== session?.user.id).map((u) => <View key={u.id} style={[styles.row, discoverStyles.personRow]}>
            <Avatar.Text size={44} label={u.displayName.slice(0, 1)} color={colors.ink} style={{ backgroundColor: colors.orchid }} />
            <Button style={{ flex: 1 }} textColor={colors.pearl} contentStyle={{ justifyContent: "flex-start", minHeight: 48 }} onPress={() => router.push({ pathname: "/profile", params: { id: u.id } })}>{u.displayName}</Button>
            <Button mode="contained" buttonColor={colors.lime} textColor={colors.ink} style={{ borderRadius: 14 }} onPress={async () => { if (!session || preview) { setNotice("Sign in to follow people"); return; } try { await client.follow(u.id); setNotice(`Following ${u.displayName}`); } catch (e) { setNotice(String(e)); } }}>Follow</Button>
          </View>)}
        </View>
      </Page>
      <LogButton />
    </View>
  );
}

const discoverStyles = {
  controls: { flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "space-between" as const, marginVertical: 8 },
  filterLabel: { ...font.semibold, color: colors.pearl, marginTop: 12, marginBottom: 6 },
  chips: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 6 },
  advanced: { gap: 8, marginVertical: 10 },
  input: { backgroundColor: colors.surface },
  catalogTitle: { ...font.semibold, textAlign: "center" as const, color: colors.pearl, marginVertical: 10 },
  catalog: { paddingBottom: 8, gap: 10 },
  peopleSection: { marginTop: 22, paddingTop: 18, borderTopWidth: 1, borderColor: colors.outline },
  peopleTitle: { ...font.semibold, textAlign: "center" as const, marginBottom: 12, color: colors.pearl },
  personRow: { paddingHorizontal: 8, paddingVertical: 6, marginBottom: 8, borderRadius: 6, borderWidth: 1, borderColor: colors.outline, backgroundColor: colors.surface },
};
