import React, { useEffect, useMemo, useState } from "react";
import { FlatList, Keyboard, ScrollView, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Button, Icon, Searchbar, Text } from "react-native-paper";
import { LinearGradient } from "expo-linear-gradient";
import type { CatalogHit } from "@ludex/domain";
import { useLudex } from "../state";
import { Art, Empty, MotionPressable, ScriptHeading, styles } from "../ui";
import { LogForm, type Draft } from "../features/log/LogForm";
import { colors, mediaAccent } from "../theme";

const statusLabels = {
  active: "In progress",
  planned: "Watchlist",
  completed: "Finished",
  paused: "Paused",
  dropped: "Dropped",
};

export default function Log() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { session } = useLudex();
  return <LogEditor key={JSON.stringify([session?.user.id, id])} id={id} />;
}

function LogEditor({ id }: { id?: string }) {
  const { catalog, library, session, queue, store, client, settings, setNotice } = useLudex();
  const [target, setTarget] = useState<string | undefined>(id);
  const [selection, setSelection] = useState<{ title: CatalogHit; draft: Partial<Draft> }>();
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<CatalogHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [offline, setOffline] = useState(false);
  const [failure, setFailure] = useState("");
  const [retry, setRetry] = useState(0);
  const text = query.trim();
  const saved = useMemo(() => new Map(library.map((entry) => [entry.titleId, entry])), [library]);
  const local = useMemo(() => {
    const priority = (t: CatalogHit) => {
      const entry = saved.get(t.id);
      if (!entry || entry.archived) return 0;
      return entry.state === "active" ? 2 : 1;
    };
    const search = text.toLowerCase();
    return catalog
      .filter((t) => t.title.toLowerCase().includes(search))
      .sort((a, b) => {
        const rank = priority(b) - priority(a);
        if (search || rank) return rank;
        return (saved.get(b.id)?.updatedAt ?? "").localeCompare(saved.get(a.id)?.updatedAt ?? "");
      });
  }, [catalog, saved, text]);
  const results = useMemo(() => {
    const seen = new Set(local.map((t) => t.id));
    return [...local, ...matches.filter((t) => !seen.has(t.id))];
  }, [local, matches]);

  useEffect(() => {
    if (!session || target || !text) return;
    let active = true;
    setSearching(true);
    const timer = setTimeout(() => {
      client
        .searchCatalog({ text, region: String(settings.region ?? "US") })
        .then((hits) => {
          if (active) setMatches(hits);
        })
        .catch(() => {
          if (active) setOffline(true);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 240);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [client, session, settings.region, target, text]);

  useEffect(() => {
    if (!session || !target || selection) return;
    let active = true;
    async function prepare(titleId: string) {
      const cached = catalog.find((t) => t.id === titleId) ?? matches.find((t) => t.id === titleId);
      let title = cached;
      if (
        !cached ||
        (cached.media === "show" && (!cached.episodes?.length || cached.episodesPartial))
      ) {
        try {
          const detail = await client.getTitle(titleId);
          if (!cached?.episodes?.length || detail.episodes?.length) title = detail;
        } catch {
          // A cached episode list remains usable without a connection.
        }
      }
      if (!active) return;
      if (!title) {
        setFailure("Check your connection and try again.");
        return;
      }
      const draft = await store?.draft<Draft>("log:" + titleId);
      if (active) setSelection({ title, draft: draft ?? {} });
    }
    prepare(target).catch(() => {
      if (active) setFailure("Could not open your saved draft. Please try again.");
    });
    return () => {
      active = false;
    };
  }, [client, session, store, catalog, matches, target, selection, retry]);

  const reset = () => {
    setTarget(undefined);
    setSelection(undefined);
    setFailure("");
  };
  if (!session)
    return (
      <View style={s.body}>
        <Empty
          title="Keep your own journal"
          text="Sign in to log films, episodes or games and keep your drafts on this device."
          label="Sign in"
          action={() => router.push("/auth")}
        />
      </View>
    );
  if (target)
    return (
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={s.body}
      >
        {selection ? (
          <LogForm
            key={target}
            title={selection.title}
            reloadEpisodes={() => client.getTitle(target)}
            item={saved.get(target)}
            draft={selection.draft}
            onDraft={(draft) => {
              void store
                ?.saveDraft("log:" + target, draft)
                .catch(() => setNotice("Draft could not be saved on this device."));
            }}
            onSave={async (command) => {
              await queue("progress", command);
              await store
                ?.removeDraft("log:" + target)
                .catch(() =>
                  setNotice("Log saved. Clear the previous draft before logging again."),
                );
              router.back();
            }}
          />
        ) : failure ? (
          <Empty
            title="Could not open this log"
            text={failure}
            label="Try again"
            action={() => {
              setFailure("");
              setRetry((value) => value + 1);
            }}
          />
        ) : (
          <ActivityIndicator accessibilityLabel="Loading journal entry" />
        )}
        <Button onPress={reset} style={{ marginTop: 12 }}>
          Choose another title
        </Button>
      </ScrollView>
    );
  return (
    <View style={styles.page}>
      <View style={s.top}>
        <ScriptHeading text="What stayed with you?" />
        <Searchbar
          accessibilityLabel="Find a film, show or game"
          placeholder="Find a film, show or game"
          value={query}
          onChangeText={(value) => {
            setQuery(value);
            if (text !== value.trim()) {
              setMatches([]);
              setOffline(false);
              setSearching(!!value.trim());
            }
          }}
          style={[styles.search, { marginBottom: 0 }]}
          loading={searching}
        />
      </View>
      <FlatList
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.body}
        keyExtractor={(title) => title.id}
        data={results}
        ListHeaderComponent={
          <>
            {!text && (
              <MotionPressable
                accessibilityRole="button"
                accessibilityLabel="Log by chatting with Luna"
                hitSlop={0}
                onPress={() => router.replace("/companion")}
              >
                <LinearGradient colors={["#633a6aba", "#321f40b0"]} style={s.luna}>
                  <Icon source="creation-outline" size={24} color={colors.lime} />
                  <View style={{ flex: 1 }}>
                    <Text variant="titleSmall">Log by chatting with Luna</Text>
                    <Text style={styles.metadata}>Try “I finished Dune and loved it.”</Text>
                  </View>
                  <Icon source="arrow-top-right" size={18} color={colors.pearl} />
                </LinearGradient>
              </MotionPressable>
            )}
            {offline && (
              <Text accessibilityRole="alert" style={styles.metadata}>
                Search is offline. Showing saved titles only.
              </Text>
            )}
          </>
        }
        ListEmptyComponent={
          searching ? null : (
            <Empty
              title={text ? "No matches" : "Start with a title"}
              text={
                text
                  ? "Try a shorter title or another spelling."
                  : "Search for a film, series or game above."
              }
            />
          )
        }
        renderItem={({ item }) => {
          const entry = saved.get(item.id);
          const status = entry?.archived ? "Archived" : entry ? statusLabels[entry.state] : "";
          return (
            <MotionPressable
              accessibilityLabel={[`Log ${item.title}`, item.media, item.year, status]
                .filter(Boolean)
                .join(", ")}
              accessibilityRole="button"
              hitSlop={0}
              style={s.result}
              onPress={() => {
                Keyboard.dismiss();
                setTarget(item.id);
              }}
            >
              <View style={{ width: 56 }}>
                <Art title={item} borderRadius={12} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="titleMedium" numberOfLines={2}>
                  {item.title}
                </Text>
                <Text style={[styles.metadata, { color: mediaAccent(item.media) }]}>
                  {item.year ? `${item.year} · ` : ""}
                  {item.media === "movie" ? "Film" : item.media === "show" ? "Series" : "Game"}
                </Text>
                {!!status && <Text style={styles.metadata}>{status}</Text>}
              </View>
              <LinearGradient colors={["#fff0fa", "#e3c3fa"]} style={s.add}>
                <Icon source="plus" size={20} color={colors.ink} />
              </LinearGradient>
            </MotionPressable>
          );
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  top: { paddingHorizontal: 18, paddingTop: 10, gap: 10 },
  body: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 56 },
  luna: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 22,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: "#86588f",
    borderTopColor: "#f3dfff88",
  },
  result: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.outline,
  },
  add: { width: 40, height: 40, borderRadius: 15, alignItems: "center", justifyContent: "center" },
});
