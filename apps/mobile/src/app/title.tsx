import React, { useEffect, useState } from "react";
import { ScrollView, Share, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { randomUUID } from "expo-crypto";
import * as Linking from "expo-linking";
import {
  ActivityIndicator,
  Button,
  Text,
  Checkbox,
  Chip,
  Menu,
  Icon,
  TextInput,
} from "react-native-paper";
import { genreId, ratingLabel, type CatalogHit } from "@ludex/domain";
import { FriendRatings } from "../FriendRatings";
import { TitleChat } from "../features/TitleChat";
import { GameAchievements } from "../features/GameAchievements";
import { titleLink } from "../links/resolve";
import { timerMinutes } from "../features/log/timer";
import { useLudex } from "../state";
import { Art, Cover, Empty, MotionPressable, ScriptHeading, styles } from "../ui";
import { colors, font } from "../theme";
export default function Title() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TitleDetail key={id} id={id} />;
}

function TitleDetail({ id }: { id: string }) {
  const { catalog, library, client, queue, setNotice, session, pending, store, settings } =
    useLudex();
  const [title, setTitle] = useState<CatalogHit | undefined>(catalog.find((t) => t.id === id));
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [credits, setCredits] = useState(false);
  const [busy, setBusy] = useState(false);
  const [timer, setTimer] = useState<number | null>(null);
  const [filter, setFilter] = useState<number>();
  const [related, setRelated] = useState<CatalogHit[]>();
  const [regionMenu, setRegionMenu] = useState(false);
  const [regionOverride, setRegion] = useState<string>();
  const homeRegion = String(settings.region || "US").toUpperCase();
  const region = regionOverride ?? homeRegion;
  const [privateNote, setPrivateNote] = useState("");
  const media = title?.media;
  useEffect(() => {
    if (!id || id === "hidden") return;
    let active = true;
    client.getTitle(id).then(
      (result) => {
        if (active) setTitle(result);
      },
      (error) => {
        if (active) {
          setFailed(true);
          setNotice(String(error));
        }
      },
    );
    return () => {
      active = false;
    };
  }, [id, client, setNotice, attempt]);
  useEffect(() => {
    if (!media || !filter) return;
    let active = true;
    client
      .browseCatalog({ media, genre: [filter], region: media === "movie" ? homeRegion : undefined })
      .then(
        (page) => {
          if (active) setRelated(page.hits.filter((hit) => hit.id !== id));
        },
        (error) => {
          if (active) {
            setRelated([]);
            setNotice(String(error));
          }
        },
      );
    return () => {
      active = false;
    };
  }, [filter, id, media, client, setNotice, homeRegion]);
  useEffect(() => {
    store?.draft<number>("timer:" + id).then(setTimer);
  }, [store, id]);
  const item = library.find((i) => i.titleId === id);
  useEffect(() => {
    setPrivateNote(item?.note ?? "");
  }, [item?.note, id]);
  const edit = async (patch: Parameters<typeof client.editLibrary>[0]["patch"]) => {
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
  if (!id || id === "hidden") return <Empty title="Hidden title" text="This title is concealed." />;
  if (!title)
    return failed ? (
      <Empty
        title="Couldn’t load this title"
        text="Check your connection and try again."
        label="Retry"
        action={() => {
          setFailed(false);
          setAttempt((n) => n + 1);
        }}
      />
    ) : (
      <ActivityIndicator style={{ marginTop: 42 }} accessibilityLabel="Loading title" />
    );
  const logLabel =
    title.media === "movie" ? "Log film" : title.media === "show" ? "Log episode" : "Log session";
  const activeLabel = title.media === "game" ? "Playing" : "Watching";
  const listLabel = title.media === "game" ? "Backlog" : "Watchlist";
  const status = item?.archived
    ? "Archived"
    : item?.state === "planned"
      ? listLabel
      : item?.state === "active"
        ? activeLabel
        : item?.state;
  const genre = title.genres?.find((name) => genreId(title.media, name) === filter);
  const trailers = title.trailers?.filter((trailer) => trailer.url.startsWith("https://")) ?? [];
  const play = (url: string) =>
    Linking.openURL(url).catch(() => setNotice("Could not open this trailer."));
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={[styles.content, { paddingTop: 16, paddingBottom: 40 }]}
    >
      <View
        style={{
          overflow: "hidden",
          borderRadius: 26,
          borderWidth: 1,
          borderColor: "#FFE1FF45",
          marginBottom: 14,
          marginHorizontal: -8,
        }}
      >
        <Art title={title} wide decorative />
        <LinearGradient
          colors={["#1b102021", "#160a1dc9", "#27162ef7"]}
          style={{
            paddingTop: title.backdrop ? 84 : 26,
            paddingHorizontal: 14,
            paddingBottom: 20,
            flexDirection: "row",
            alignItems: "center",
            gap: 14,
          }}
        >
          <View style={{ width: "28%", maxWidth: 154, transform: [{ rotate: "-2deg" }] }}>
            <Art title={title} borderRadius={13} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.script, { color: "#ffbba8", fontSize: 24, lineHeight: 34 }]}>
              {title.media === "movie" ? "Film" : title.media === "show" ? "Series" : "Game"}
            </Text>
            <Text
              accessibilityRole="header"
              style={[
                font.bold,
                { fontSize: 25, lineHeight: 30, color: "#fff5ff", letterSpacing: -0.6 },
              ]}
            >
              {title.title}
            </Text>
            <Text style={[styles.metadata, { color: "#e4cfe7", marginTop: 6 }]}>
              {[
                title.year,
                title.runtimeMinutes && `${title.runtimeMinutes} min`,
                title.certification,
                title.rating != null ? `★ ${title.rating.toFixed(1)}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </View>
        </LinearGradient>
      </View>
      <View>
        {item && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
            <Text
              style={[
                styles.metadata,
                font.semibold,
                { color: colors.lime, textTransform: "capitalize" },
              ]}
            >
              {status}
            </Text>
            {item.rating != null && (
              <Text style={styles.metadata}>Your rating ★ {item.rating}/10</Text>
            )}
            {title.media === "show" && !!item.runs[0]?.watchedEpisodeIds.length && (
              <Text style={styles.metadata}>
                {item.runs[0].watchedEpisodeIds.length} episodes watched
              </Text>
            )}
          </View>
        )}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 9 }}>
          <TitleAction
            label={logLabel}
            icon="plus"
            tone="coral"
            onPress={() => router.push({ pathname: "/log", params: { id } })}
          />
          <TitleAction
            label={item ? "Edit library" : "Save for later"}
            icon={item ? "bookmark-check" : "bookmark-outline"}
            disabled={busy}
            expanded={item ? editing : undefined}
            onPress={() => (item ? setEditing(!editing) : edit({ state: "planned" }))}
          />
          <TitleAction
            label="Write a review"
            icon="pencil-outline"
            onPress={() => router.push({ pathname: "/review", params: { id } })}
          />
          {trailers.length > 0 && (
            <TitleAction
              label="Play trailer"
              icon="play"
              tone="lilac"
              onPress={() => play(trailers[0].url)}
            />
          )}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 }}>
          <Button
            compact
            icon="share-variant-outline"
            contentStyle={{ minHeight: 46 }}
            onPress={() =>
              Share.share({ message: title.title + "\n" + titleLink(id) }).catch(() =>
                setNotice("Could not open sharing. Try again."),
              )
            }
          >
            Share title
          </Button>
          {!item && (
            <Button
              compact
              contentStyle={{ minHeight: 46 }}
              icon="tune"
              onPress={() => setEditing(!editing)}
              accessibilityState={{ expanded: editing }}
            >
              Library options
            </Button>
          )}
        </View>
        {editing && (
          <View style={styles.glass}>
            <ScriptHeading text="Your library" compact />
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 8,
                marginVertical: 6,
              }}
            >
              {(
                [
                  ["planned", listLabel],
                  ["active", activeLabel],
                  ["paused", "Pause"],
                  ["dropped", "Drop"],
                ] as const
              ).map(([state, label]) => (
                <Chip
                  key={state}
                  disabled={busy}
                  selected={item?.state === state}
                  onPress={() => edit({ state, ...(item?.archived && { archived: false }) })}
                >
                  {label}
                </Chip>
              ))}
            </View>
            <Checkbox.Item
              disabled={busy}
              label="Owned"
              status={item?.owned ? "checked" : "unchecked"}
              onPress={() => edit({ owned: !item?.owned })}
            />

            <Checkbox.Item
              disabled={busy || !item}
              label="Archived"
              status={item?.archived ? "checked" : "unchecked"}
              onPress={() => edit({ archived: !item?.archived })}
            />
            <Text style={styles.metadata}>Only you can see this note.</Text>
            <TextInput
              mode="outlined"
              label="Private note"
              value={privateNote}
              onChangeText={setPrivateNote}
              multiline
              maxLength={4000}
              accessibilityLabel="Private library note"
              style={{ marginTop: 8 }}
            />
            <Button
              mode="outlined"
              disabled={busy || privateNote === (item?.note ?? "")}
              onPress={() => void edit({ note: privateNote })}
            >
              Save private note
            </Button>
            <Button onPress={() => setEditing(false)}>Close options</Button>
          </View>
        )}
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
              {timer === null ? "Start a session timer" : "Stop timer and review estimate"}
            </Button>
            <Text style={styles.metadata}>
              The timer is an estimate. Review the minutes before saving; it never marks story
              completion.
            </Text>
          </>
        ) : null}

        <TitleChat title={title} />
        {failed && (
          <Button
            icon="reload"
            onPress={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          >
            Retry missing details
          </Button>
        )}
        {title.tagline && (
          <Text
            style={{
              ...font.script,
              marginTop: 14,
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
            title.seasonCount && `${title.seasonCount} season${title.seasonCount === 1 ? "" : "s"}`,
            title.episodeCount &&
              `${title.episodeCount} episode${title.episodeCount === 1 ? "" : "s"}`,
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
                style={{
                  maxWidth: "100%",
                  borderRadius: 20,
                  backgroundColor: value === filter && value ? "#693f70" : "#412a4f",
                  borderWidth: 1,
                  borderColor: "#ffddff56",
                }}
                textStyle={{ color: "#fff6fd" }}
                selected={value !== undefined && value === filter}
                onPress={
                  value
                    ? () => {
                        setRelated(undefined);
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
        {filter && genre && (
          <Button
            mode="outlined"
            icon="arrow-top-right"
            contentStyle={{ minHeight: 46 }}
            style={{ alignSelf: "flex-start", marginBottom: 12 }}
            onPress={() =>
              router.push({ pathname: "/(tabs)/discover", params: { media: title.media, genre } })
            }
          >
            Browse all {genre}
          </Button>
        )}
        {filter && !related && <ActivityIndicator accessibilityLabel="Finding related titles" />}
        {filter && related?.length === 0 && (
          <Text style={styles.metadata}>No related titles available.</Text>
        )}
        {filter && related && related.length > 0 ? (
          <ScrollView horizontal contentContainerStyle={{ gap: 12, marginBottom: 14 }}>
            {related.map((hit) => (
              <Cover key={hit.id} title={hit} width={108} />
            ))}
          </ScrollView>
        ) : null}
        {!!title.ratings?.length && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
            {title.ratings.map((r) => (
              <View
                key={r.source}
                style={[
                  styles.glass,
                  { marginVertical: 0, padding: 10, gap: 1, borderRadius: 16, flexGrow: 1 },
                ]}
              >
                <Text style={styles.metadata}>{r.source}</Text>
                <Text style={[font.bold, { color: colors.pearl }]}>
                  {ratingLabel(r.source, r.rating)}
                </Text>
                {r.count != null && (
                  <Text style={styles.metadata}>{r.count.toLocaleString()} votes</Text>
                )}
              </View>
            ))}
          </View>
        )}
        {session && <FriendRatings key={session.user.id + id} titleId={id} client={client} />}
        {!!title.watchProviders && (
          <View style={styles.glass}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                flexWrap: "wrap",
                justifyContent: "space-between",
              }}
            >
              <ScriptHeading text="Where to watch" compact />
              <Menu
                visible={regionMenu}
                onDismiss={() => setRegionMenu(false)}
                anchor={
                  <Button
                    mode="outlined"
                    icon="chevron-down"
                    disabled={!Object.keys(title.watchProviders).length}
                    accessibilityLabel={`Streaming region, ${region}`}
                    onPress={() => setRegionMenu(true)}
                  >
                    {region}
                  </Button>
                }
              >
                {[...new Set([homeRegion, ...Object.keys(title.watchProviders).sort()])].map(
                  (code) => (
                    <Menu.Item
                      key={code}
                      title={code}
                      onPress={() => {
                        setRegion(code);
                        setRegionMenu(false);
                      }}
                    />
                  ),
                )}
              </Menu>
            </View>
            {(() => {
              const offer = title.watchProviders?.[region];
              if (!offer)
                return <Text style={styles.metadata}>No availability data for {region}.</Text>;
              return (
                <View>
                  {(
                    [
                      ["Subscription", offer.stream],
                      ["Free or with ads", offer.free],
                      ["Rent", offer.rent],
                      ["Buy", offer.buy],
                    ] as const
                  ).map(([label, providers]) =>
                    providers?.length ? (
                      <View key={label} style={{ marginTop: 8 }}>
                        <Text style={styles.metadata}>{label}</Text>
                        {providers.map((provider, index) => (
                          <Text
                            key={`${provider}-${index}`}
                            style={{ color: colors.pearl, marginVertical: 2 }}
                          >
                            • {provider}
                          </Text>
                        ))}
                      </View>
                    ) : null,
                  )}
                  {offer.url?.startsWith("https://") && (
                    <Button
                      icon="open-in-new"
                      onPress={() =>
                        Linking.openURL(offer.url).catch(() =>
                          setNotice("Could not open streaming options."),
                        )
                      }
                    >
                      Open streaming options
                    </Button>
                  )}
                  {title.watchAttribution ? (
                    <Text style={[styles.metadata, { marginTop: 8 }]}>
                      {title.watchAttribution}
                    </Text>
                  ) : null}
                </View>
              );
            })()}
          </View>
        )}
        {!!(
          title.directors?.length ||
          title.creators?.length ||
          title.writers?.length ||
          title.developers?.length ||
          title.publishers?.length ||
          title.cast?.length
        ) && (
          <Button
            icon={credits ? "chevron-up" : "chevron-down"}
            accessibilityState={{ expanded: credits }}
            onPress={() => setCredits(!credits)}
          >
            {title.media === "game" ? "Studios & credits" : "Cast & crew"}
          </Button>
        )}
        {credits && (
          <View style={styles.glass}>
            {title.directors?.length ? (
              <CreditLine
                label="Directed by"
                names={title.directors}
                media={title.media}
                role="director"
              />
            ) : null}
            {title.creators?.length ? (
              <CreditLine
                label="Created by"
                names={title.creators}
                media={title.media}
                role="creator"
              />
            ) : null}
            {title.writers?.length ? (
              <CreditLine label="Written by" names={title.writers} media={title.media} />
            ) : null}
            {title.developers?.length ? (
              <CreditLine label="Developed by" names={title.developers} media={title.media} />
            ) : null}
            {title.publishers?.length ? (
              <CreditLine label="Published by" names={title.publishers} media={title.media} />
            ) : null}
            {title.cast?.length ? (
              <View style={{ marginVertical: 10 }}>
                <Text style={styles.metadata}>Cast</Text>
                {title.cast.slice(0, 12).map((person, index) => (
                  <Button
                    key={`${person.name}-${index}`}
                    compact
                    contentStyle={{ justifyContent: "flex-start" }}
                    onPress={() =>
                      router.push({
                        pathname: "/(tabs)/discover",
                        params: { media: title.media, actor: person.name },
                      })
                    }
                  >
                    {person.name}
                    {person.character ? ` · ${person.character}` : ""}
                  </Button>
                ))}
              </View>
            ) : null}
          </View>
        )}
        {title.synopsis ? (
          <Text variant="bodyLarge" style={{ lineHeight: 27, marginBottom: 20 }}>
            {title.synopsis}
          </Text>
        ) : null}
        {title.platform ? (
          <Text style={styles.metadata}>Original platform / edition: {title.platform}</Text>
        ) : null}
        {!!title.platforms?.length && (
          <View style={{ marginVertical: 8 }}>
            <Text style={styles.metadata}>Platforms</Text>
            <Text style={{ color: colors.pearl }}>{title.platforms.join(" · ")}</Text>
          </View>
        )}
        {!!title.timeToBeat && (
          <View style={{ marginVertical: 8 }}>
            <Text style={styles.metadata}>Estimated time to beat</Text>
            <Text style={{ color: colors.pearl }}>
              {[
                title.timeToBeat.hastily ? `Main story ${title.timeToBeat.hastily}h` : "",
                title.timeToBeat.normally ? `Main + extras ${title.timeToBeat.normally}h` : "",
                title.timeToBeat.completely ? `Completionist ${title.timeToBeat.completely}h` : "",
              ]
                .filter(Boolean)
                .join(" · ") || "No estimate available"}
              {title.timeToBeat.count
                ? ` · ${title.timeToBeat.count.toLocaleString()} reports`
                : ""}
            </Text>
          </View>
        )}
        {!!title.multiplayerModes?.length && (
          <View style={{ marginVertical: 8 }}>
            <Text style={styles.metadata}>Multiplayer</Text>
            {title.multiplayerModes.map((mode, index) => (
              <Text
                key={`${mode.platform ?? "mode"}-${index}`}
                style={{ color: colors.pearl, marginTop: 3 }}
              >
                {[
                  mode.platform,
                  mode.onlineCoop
                    ? `Online co-op${mode.onlineMax ? ` · up to ${mode.onlineMax}` : ""}`
                    : "",
                  mode.offlineCoop
                    ? `Local co-op${mode.offlineMax ? ` · up to ${mode.offlineMax}` : ""}`
                    : "",
                  mode.splitScreen ? "Split screen" : "",
                ]
                  .filter(Boolean)
                  .join(" · ") || "No co-op details available"}
              </Text>
            ))}
          </View>
        )}
        {trailers.length > 1 && (
          <View style={{ marginVertical: 16 }}>
            <Text variant="titleMedium" style={styles.metadata}>
              More trailers
            </Text>
            {trailers.slice(1).map((trailer, index) => (
              <Button
                key={`${trailer.url}-${index}`}
                icon="play-circle-outline"
                contentStyle={{ justifyContent: "flex-start" }}
                onPress={() => play(trailer.url)}
              >
                {trailer.name || "Watch trailer"}
              </Button>
            ))}
          </View>
        )}
        {title.artworkAttribution ? (
          <Text style={[styles.metadata, { marginVertical: 12 }]}>{title.artworkAttribution}</Text>
        ) : null}
        <GameAchievements title={title} />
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
              <Text style={styles.metadata}>{p.error ?? "Durable on this device"}</Text>
            </View>
          ))}
      </View>
    </ScrollView>
  );
}

function TitleAction({
  label,
  icon,
  onPress,
  tone = "glass",
  disabled = false,
  expanded,
}: {
  label: string;
  icon: string;
  onPress: () => void;
  tone?: "coral" | "glass" | "lilac";
  disabled?: boolean;
  expanded?: boolean;
}) {
  const color = tone === "glass" ? colors.pearl : colors.ink;
  return (
    <View style={{ flexGrow: 1, flexBasis: "45%", opacity: disabled ? 0.6 : 1 }}>
      <MotionPressable
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={disabled}
        accessibilityState={{ disabled, expanded }}
        onPress={onPress}
      >
        <LinearGradient
          colors={
            tone === "coral"
              ? ["#ffaf9c", "#ff735f"]
              : tone === "lilac"
                ? ["#fce7ff", "#d9b9fa"]
                : ["#51365b", "#301d3a"]
          }
          style={{
            flexDirection: "row",
            justifyContent: "center",
            alignItems: "center",
            gap: 6,
            paddingHorizontal: 6,
            minHeight: 48,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: "#ffddff56",
            borderTopColor: "#fff1daaf",
          }}
        >
          <Icon source={icon} color={color} size={18} />
          <Text
            style={[font.semibold, { fontSize: 13, color, flexShrink: 1, textAlign: "center" }]}
          >
            {label}
          </Text>
        </LinearGradient>
      </MotionPressable>
    </View>
  );
}

function CreditLine({
  label,
  names,
  media,
  role,
}: {
  label: string;
  names: string[];
  media: CatalogHit["media"];
  role?: "actor" | "director" | "creator";
}) {
  return (
    <View style={{ marginVertical: 4 }}>
      <Text style={styles.metadata}>{label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {!role ? (
          <Text>{names.join(" · ")}</Text>
        ) : (
          names.map((name, index) => (
            <Button
              key={`${name}-${index}`}
              compact
              contentStyle={{ minHeight: 36 }}
              onPress={() =>
                router.push({
                  pathname: "/(tabs)/discover",
                  params: { media, [role]: name },
                })
              }
            >
              {name}
            </Button>
          ))
        )}
      </View>
    </View>
  );
}
