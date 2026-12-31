import React, { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { randomUUID } from "expo-crypto";
import * as Linking from "expo-linking";
import { Button, Text, Checkbox, Chip, Menu, TextInput } from "react-native-paper";
import { genreId, ratingLabel, type CatalogHit } from "@ludex/domain";
import { FriendRatings } from "../FriendRatings";
import { TitleChat } from "../features/TitleChat";
import { GameAchievements } from "../features/GameAchievements";
import { timerMinutes } from "../features/log/timer";
import { useLudex } from "../state";
import { Art, Cover, Heading, styles } from "../ui";
import { colors } from "../theme";
export default function Title() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TitleDetail key={id} id={id} />;
}

function TitleDetail({ id }: { id: string }) {
  const {
    catalog,
    library,
    client,
    queue,
    setNotice,
    session,
    pending,
    store,
  } = useLudex();
  const [title, setTitle] = useState<CatalogHit | undefined>(
    catalog.find((t) => t.id === id),
  );
  const [busy, setBusy] = useState(false);
  const [timer, setTimer] = useState<number | null>(null);
  const [filter, setFilter] = useState<number>();
  const [related, setRelated] = useState<CatalogHit[]>([]);
  const [regionMenu, setRegionMenu] = useState(false);
  const [region, setRegion] = useState("US");
  const [privateNote, setPrivateNote] = useState("");
  const media = title?.media;
  useEffect(() => {
    if (id === "hidden") return;
    let active = true;
    client.getTitle(id).then(
      (result) => {
        if (active) setTitle(result);
      },
      (error) => {
        if (active) setNotice(String(error));
      },
    );
    return () => {
      active = false;
    };
  }, [id, client, setNotice]);
  useEffect(() => {
    if (!media || !filter) return;
    let active = true;
    client.browseCatalog({ media, genre: [filter] }).then(
      (page) => {
        if (active) setRelated(page.hits.filter((hit) => hit.id !== id));
      },
      (error) => {
        if (active) setNotice(String(error));
      },
    );
    return () => {
      active = false;
    };
  }, [filter, id, media, client, setNotice]);
  useEffect(() => {
    store?.draft<number>("timer:" + id).then(setTimer);
  }, [store, id]);
  useEffect(() => {
    store?.cached<Record<string, unknown>>("settings").then((saved) => {
      if (saved) setRegion(String(saved.region ?? "US").toUpperCase());
    });
  }, [store]);
  const item = library.find((i) => i.titleId === id);
  useEffect(() => { setPrivateNote(item?.note ?? ""); }, [item?.note, id]);
  const edit = async (
    patch: Parameters<typeof client.editLibrary>[0]["patch"],
  ) => {
    if (id === "hidden") {
      setNotice("This title is concealed.");
      return;
    }
    if (!session) {
      router.push("/auth");
      return;
    }
    setBusy(true);
    try {
      await queue("library", {
        commandId: randomUUID(),
        titleId: id,
        baseVersion: item?.version ?? 0,
        patch,
      });
    } catch (e) {
      setNotice(String(e));
    } finally {
      setBusy(false);
    }
  };
  if (!title) return <Text style={{ padding: 24 }}>Loading title…</Text>;
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={[
        styles.content,
        { paddingTop: 16, paddingBottom: 40 },
      ]}
    >
      <Art title={title} wide />
      <View style={{ marginTop: 24 }}>
        <Heading
          context={`${title.media} · ${title.year ?? "Year unknown"}`}
          title={title.title}
        />
        {title.tagline && (
          <Text
            style={{
              fontFamily: "LudexYellowtail",
              fontSize: 28,
              lineHeight: 36,
              color: colors.orchid,
            }}
          >
            {title.tagline}
          </Text>
        )}
        <Text style={styles.metadata}>
          {[
            title.releaseDate,
            title.status,
            title.runtimeMinutes && `${title.runtimeMinutes} min`,
            title.certification,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 8,
            marginVertical: 12,
          }}
        >
          {title.genres?.map((name) => {
            const value = genreId(title.media, name);
            return (
              <Chip
                key={name}
                selected={value !== undefined && value === filter}
                onPress={
                  value
                    ? () => {
                        setRelated([]);
                        setFilter(value === filter ? undefined : value);
                      }
                    : undefined
                }
              >
                {name}
              </Chip>
            );
          })}
        </View>
        {filter && related.length > 0 ? (
          <ScrollView
            horizontal
            contentContainerStyle={{ gap: 12, marginBottom: 14 }}
          >
            {related.map((hit) => (
              <Cover key={hit.id} title={hit} width={108} />
            ))}
          </ScrollView>
        ) : null}
        {title.ratings?.map((r) => (
          <Text key={r.source} style={styles.metadata}>
            {r.source} · {ratingLabel(r.source, r.rating)}{r.count != null ? ` · ${r.count.toLocaleString()} votes` : ""}
          </Text>
        ))}
        {session && (
          <FriendRatings
            key={session.user.id + id}
            titleId={id}
            client={client}
          />
        )}
        {title.directors?.length ? <CreditLine label="Directed by" names={title.directors} media={title.media} role="director" /> : null}
        {title.creators?.length ? <CreditLine label="Created by" names={title.creators} media={title.media} role="creator" /> : null}
        {title.writers?.length ? <CreditLine label="Written by" names={title.writers} media={title.media} role="creator" /> : null}
        {title.developers?.length ? <CreditLine label="Developed by" names={title.developers} media={title.media} role="director" /> : null}
        {title.publishers?.length ? <CreditLine label="Published by" names={title.publishers} media={title.media} role="director" /> : null}
        {title.cast?.length ? (
          <View style={{ marginVertical: 10 }}>
            <Text style={styles.metadata}>Cast</Text>
            {title.cast.slice(0, 12).map((person, index) => <Button key={`${person.name}-${index}`} compact contentStyle={{ justifyContent: "flex-start" }} onPress={() => router.push({ pathname: "/(tabs)/discover", params: { media: title.media, actor: person.name } })}>{person.name}{person.character ? ` · ${person.character}` : ""}</Button>)}
          </View>
        ) : null}
        {title.synopsis ? (
          <Text
            variant="bodyLarge"
            style={{ lineHeight: 27, marginBottom: 20 }}
          >
            {title.synopsis}
          </Text>
        ) : null}
        {title.platform ? (
          <Text style={styles.metadata}>
            Original platform / edition: {title.platform}
          </Text>
        ) : null}
        {!!title.platforms?.length && <View style={{ marginVertical: 8 }}>
          <Text style={styles.metadata}>Platforms</Text>
          <Text style={{ color: colors.pearl }}>{title.platforms.join(" · ")}</Text>
        </View>}
        {!!title.timeToBeat && <View style={{ marginVertical: 8 }}>
          <Text style={styles.metadata}>Estimated time to beat</Text>
          <Text style={{ color: colors.pearl }}>
            {[title.timeToBeat.hastily ? `Main story ${title.timeToBeat.hastily}h` : "", title.timeToBeat.normally ? `Main + extras ${title.timeToBeat.normally}h` : "", title.timeToBeat.completely ? `Completionist ${title.timeToBeat.completely}h` : ""].filter(Boolean).join(" · ") || "No estimate available"}
            {title.timeToBeat.count ? ` · ${title.timeToBeat.count.toLocaleString()} reports` : ""}
          </Text>
        </View>}
        {!!title.multiplayerModes?.length && <View style={{ marginVertical: 8 }}>
          <Text style={styles.metadata}>Multiplayer</Text>
          {title.multiplayerModes.map((mode, index) => <Text key={`${mode.platform ?? "mode"}-${index}`} style={{ color: colors.pearl, marginTop: 3 }}>
            {[mode.platform, mode.onlineCoop ? `Online co-op${mode.onlineMax ? ` · up to ${mode.onlineMax}` : ""}` : "", mode.offlineCoop ? `Local co-op${mode.offlineMax ? ` · up to ${mode.offlineMax}` : ""}` : "", mode.splitScreen ? "Split screen" : ""].filter(Boolean).join(" · ") || "No co-op details available"}
          </Text>)}
        </View>}
        {!!title.trailers?.length && <View style={{ marginVertical: 16 }}>
          <Text variant="titleMedium" style={styles.metadata}>Trailers</Text>
          {title.trailers.map((trailer, index) => <Button key={`${trailer.url}-${index}`} icon="play-circle-outline" contentStyle={{ justifyContent: "flex-start" }} onPress={() => Linking.openURL(trailer.url)}>{trailer.name || "Watch trailer"}</Button>)}
        </View>}
        {!!title.watchProviders && <View style={{ marginVertical: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text variant="titleMedium" style={styles.metadata}>Where to watch</Text>
            <Menu visible={regionMenu} onDismiss={() => setRegionMenu(false)} anchor={<Button onPress={() => setRegionMenu(true)}>{region}</Button>}>
              {Object.keys(title.watchProviders).sort().map((code) => <Menu.Item key={code} title={code} onPress={() => { setRegion(code); setRegionMenu(false); }} />)}
            </Menu>
          </View>
          {(() => {
            const offer = title.watchProviders?.[region];
            if (!offer) return <Text style={styles.metadata}>No availability data for {region}.</Text>;
            return <View>
              {([["Subscription", offer.stream], ["Free or with ads", offer.free], ["Rent", offer.rent], ["Buy", offer.buy]] as const).map(([label, providers]) => providers?.length ? <View key={label} style={{ marginTop: 8 }}>
                <Text style={styles.metadata}>{label}</Text>
                {providers.map((provider, index) => <Text key={`${provider}-${index}`} style={{ color: colors.pearl, marginVertical: 2 }}>• {provider}</Text>)}
              </View> : null)}
              {title.watchAttribution ? <Text style={[styles.metadata, { marginTop: 8 }]}>{title.watchAttribution}</Text> : null}
            </View>;
          })()}
        </View>}
        {title.artworkAttribution ? (
          <Text style={[styles.metadata, { marginVertical: 12 }]}>
            {title.artworkAttribution}
          </Text>
        ) : null}
        <Button
          mode="contained"
          icon="plus"
          disabled={id === "hidden"}
          onPress={() => router.push({ pathname: "/log", params: { id } })}
          contentStyle={{ minHeight: 52 }}
        >
          Log{" "}
          {title.media === "show"
            ? "episode"
            : title.media === "movie"
              ? "viewing"
              : "session"}
        </Button>
        <Button
          icon="pencil-outline"
          disabled={id === "hidden"}
          onPress={() => router.push({ pathname: "/review", params: { id } })}
          style={{ marginTop: 12 }}
        >
          Write a review
        </Button>
        <TitleChat title={title} />
        <GameAchievements title={title} />
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 8,
            marginVertical: 24,
          }}
        >
          {[
            ["planned", "Plan / backlog"],
            ["active", "Active"],
            ["paused", "Pause"],
            ["dropped", "Drop"],
          ].map(([state, label]) => (
            <Chip
              key={state}
              disabled={busy}
              selected={item?.state === state}
              onPress={() => edit({ state: state as "planned" })}
            >
              {label}
            </Chip>
          ))}
        </View>
        <Checkbox.Item
          label="Owned / in my collection"
          status={item?.owned ? "checked" : "unchecked"}
          onPress={() => edit({ owned: !item?.owned })}
        />
        <Text style={styles.metadata}>Ownership is a collection flag only. It does not record play or viewing progress.</Text>
        <Checkbox.Item
          label="Archive this library item"
          status={item?.archived ? "checked" : "unchecked"}
          onPress={() => edit({ archived: !item?.archived })}
        />
        <Text style={[styles.metadata, { marginTop: 8 }]}>Private note</Text>
        <Text style={styles.metadata}>Only you can see this note. Add a reminder before you watch or play.</Text>
        <TextInput
          mode="outlined"
          label="Personal reminder"
          value={privateNote}
          onChangeText={setPrivateNote}
          multiline
          maxLength={2000}
          accessibilityLabel="Private library note"
          style={{ marginTop: 8 }}
        />
        <Button mode="outlined" disabled={busy || privateNote === (item?.note ?? "")} onPress={() => void edit({ note: privateNote })}>
          Save private note
        </Button>
        {title.media === "game" ? (
          <>
            <Button
              icon={timer === null ? "timer-outline" : "timer-off-outline"}
              onPress={async () => {
                if (timer === null) {
                  const start = Date.now();
                  setTimer(start);
                  await store?.saveDraft("timer:" + id, start);
                  setNotice("Timer started by you. It estimates time only.");
                } else {
                  const minutes = timerMinutes(timer);
                  await store?.removeDraft("timer:" + id);
                  setTimer(null);
                  await store?.saveDraft("log:" + id, {
                    minutes: String(minutes),
                    kind: "game-session",
                  });
                  router.push({ pathname: "/log", params: { id } });
                }
              }}
            >
              {timer === null
                ? "Start a session timer"
                : "Stop timer and review estimate"}
            </Button>
            <Text style={styles.metadata}>
              The timer is an estimate. Review the minutes before saving; it
              never marks story completion.
            </Text>
          </>
        ) : null}
        <Text style={styles.metadata}>
          Library state records your intent. It never manufactures watched
          episodes, game achievements or completion.
        </Text>
        {pending
          .filter((p) => p.payload.titleId === id)
          .map((p) => (
            <View
              key={p.commandId}
              style={{
                backgroundColor: colors.surface,
                padding: 16,
                marginTop: 16,
              }}
            >
              <Text>
                {p.status === "pending"
                  ? "Waiting to sync"
                  : p.status === "conflict"
                    ? "Conflict — review before retry"
                    : "Rejected"}
              </Text>
              <Text style={styles.metadata}>
                {p.error ?? "Durable on this device"}
              </Text>
            </View>
          ))}
      </View>
    </ScrollView>
  );
}

function CreditLine({ label, names, media, role }: { label: string; names: string[]; media: CatalogHit["media"]; role: "actor" | "director" | "creator" }) {
  return <View style={{ marginVertical: 4 }}>
    <Text style={styles.metadata}>{label}</Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
      {names.map((name, index) => <Button key={`${name}-${index}`} compact contentStyle={{ minHeight: 36 }} onPress={() => router.push({ pathname: "/(tabs)/discover", params: { media, [role]: name } })}>{name}</Button>)}
    </View>
  </View>;
}
