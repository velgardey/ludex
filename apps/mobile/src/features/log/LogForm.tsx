import React, { useEffect, useRef, useState } from "react";
import { View, StyleSheet } from "react-native";
import {
  Button,
  Checkbox,
  HelperText,
  ActivityIndicator,
  Text,
  TextInput,
} from "react-native-paper";
import { randomUUID } from "expo-crypto";
import type {
  CatalogHit,
  LibraryItem,
  ProgressCommand,
  ProgressChange,
  Audience,
} from "@ludex/domain";
import { buildLog, nextEpisodeId } from "./model";
import { describeRun } from "@ludex/domain";
import { MotionPressable, Art, styles } from "../../ui";
import { LinearGradient } from "expo-linear-gradient";
import { EpisodePicker } from "./EpisodePicker";
import { ChoiceRow } from "../ChoiceRow";
import { LogDate, LogRating, localDay } from "./LogControls";
import { colors, display } from "../../theme";
export type Draft = {
  kind: ProgressChange["kind"];
  day: string;
  rating: string;
  note: string;
  liked: boolean;
  audience: "private" | "public" | "friends";
  episodeId: string;
  minutes: string;
  playedOn: string;
  emulator: string;
  milestone: string;
  hideSpoilers: boolean;
  newRun: boolean;
  selectedRunId: string;
};
export function LogForm({
  title: initialTitle,
  reloadEpisodes,
  item,
  onSave,
  draft,
  onDraft,
}: {
  title: CatalogHit;
  reloadEpisodes?: () => Promise<CatalogHit>;
  item?: LibraryItem;
  onSave: (c: ProgressCommand) => Promise<void>;
  draft?: Partial<Draft>;
  onDraft?: (d: Draft) => void;
}) {
  const [refreshed, setRefreshed] = useState<CatalogHit>();
  const [refreshing, setRefreshing] = useState(false);
  const [episodeError, setEpisodeError] = useState("");
  const title = refreshed ?? initialTitle;
  const [form, setForm] = useState<Draft>({
    kind:
      title.media === "movie"
        ? "movie-viewed"
        : title.media === "show"
          ? "episode-watched"
          : "game-session",
    day: localDay(),
    rating: "",
    note: "",
    liked: false,
    audience: "private",
    episodeId: (item?.runs.length ?? 0) > 1 ? "" : (nextEpisodeId(title, item) ?? ""),
    minutes: "",
    playedOn: item?.playedOn ?? "",
    emulator: item?.emulator ?? "",
    milestone: "",
    hideSpoilers: false,
    newRun: title.media === "movie" && !!item?.runs.some((run) => run.movieViewed),
    selectedRunId:
      (title.media === "show" || title.media === "game") && item?.runs.length === 1
        ? item.runs[0].id
        : "",
    ...draft,
  });
  const [extras, setExtras] = useState(!!draft?.note || !!draft?.emulator);
  const [timer, setTimer] = useState(
    draft?.kind === "session-started" || draft?.kind === "session-ended",
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const submitting = useRef(false);
  const [commandId] = useState(() => randomUUID());
  const [runId] = useState(() => randomUUID());
  const edited = useRef(false);
  useEffect(() => {
    if (edited.current && !submitting.current) onDraft?.(form);
  }, [form]);
  const update = (patch: Partial<Draft>) => {
    edited.current = true;
    setForm((v) => ({ ...v, ...patch }));
    setError("");
  };
  const save = async () => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      const command = buildLog({
        ...form,
        title,
        item,
        commandId,
        runId: form.newRun
          ? runId
          : form.selectedRunId || (item?.runs.length === 1 ? item.runs[0].id : "") || runId,
        audience: { kind: form.audience } as Audience,
      });
      await onSave(command);
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save. Your draft is retained.");
      submitting.current = false;
    } finally {
      setBusy(false);
    }
  };
  const choices: titleChoice[] =
    title.media === "movie"
      ? [{ value: "movie-viewed", label: "Viewed" }]
      : title.media === "show"
        ? [
            { value: "episode-watched", label: "Watched" },
            { value: "episode-skipped", label: "Skipped" },
          ]
        : [
            { value: "game-session", label: "Session" },
            { value: "story-completed", label: "Finished" },
            { value: "milestone", label: "Milestone" },
          ];
  const now = new Date().toISOString();
  const episodes = (title.episodes ?? [])
    .filter((e) => e.releasedAt && e.releasedAt <= now)
    .sort((a, b) => a.order - b.order);
  const loggingEpisode = form.kind === "episode-watched" || form.kind === "episode-skipped";
  const needsRun =
    (title.media === "show" || title.media === "game") &&
    (item?.runs.length ?? 0) > 1 &&
    !form.selectedRunId &&
    !form.newRun;
  const disabled =
    busy || saved || needsRun || (loggingEpisode && !episodes.some((e) => e.id === form.episodeId));
  async function refreshEpisodes() {
    if (!reloadEpisodes || refreshing) return;
    setRefreshing(true);
    setEpisodeError("");
    try {
      const detail = await reloadEpisodes();
      const now = new Date().toISOString();
      if (!detail.episodes?.some((e) => e.releasedAt && e.releasedAt <= now)) {
        setEpisodeError("No released episodes found yet.");
        return;
      }
      setRefreshed(detail);
      setForm((previous) => {
        if (
          detail.episodes?.some(
            (e) => e.id === previous.episodeId && e.releasedAt && e.releasedAt <= now,
          )
        )
          return previous;
        const next = nextEpisodeId(
          detail,
          previous.newRun ? undefined : item,
          now,
          previous.selectedRunId,
        );
        return { ...previous, episodeId: next ?? "" };
      });
    } catch {
      setEpisodeError("Could not refresh episodes. Check your connection and retry.");
    } finally {
      setRefreshing(false);
    }
  }
  const selectKind = (kind: Draft["kind"]) => update({ kind });
  return (
    <View style={{ gap: 12 }}>
      <LinearGradient colors={["#5b3162aa", "#2e1c39b0"]} style={sheet.hero}>
        <View style={{ width: 60 }}>
          <Art title={title} borderRadius={13} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="titleLarge" style={[display, { fontSize: 21, lineHeight: 27 }]}>
            {title.title}
          </Text>
          <Text style={styles.metadata}>
            {title.year ? title.year + " · " : ""}
            {title.media}
            {title.platform ? " · " + title.platform : ""}
          </Text>
        </View>
      </LinearGradient>
      {timer ? (
        <>
          <ChoiceRow
            choices={[
              { value: "session-started", label: "Start now" },
              { value: "session-ended", label: "End session" },
            ]}
            value={form.kind}
            onChange={selectKind}
          />
          <Text style={styles.metadata}>
            Starting or ending a session does not mark it complete.
          </Text>
        </>
      ) : choices.length > 1 ? (
        <ChoiceRow choices={choices} value={form.kind} onChange={selectKind} />
      ) : null}
      {loggingEpisode && !needsRun ? (
        <View>
          <EpisodePicker
            episodes={episodes}
            episodeId={form.episodeId}
            run={form.newRun ? undefined : item?.runs.find((run) => run.id === form.selectedRunId)}
            onChange={(episodeId) => update({ episodeId })}
          />
          {title.episodesPartial && (
            <Text style={styles.metadata}>Only some seasons are available.</Text>
          )}
          {reloadEpisodes && (!episodes.length || title.episodesPartial) && (
            <Button
              icon="refresh"
              mode="outlined"
              loading={refreshing}
              disabled={refreshing || busy}
              onPress={refreshEpisodes}
              contentStyle={{ minHeight: 46 }}
            >
              Refresh episodes
            </Button>
          )}
          {!!episodeError && (
            <Text accessibilityRole="alert" style={styles.metadata}>
              {episodeError}
            </Text>
          )}
        </View>
      ) : null}
      {form.kind === "game-session" || form.kind === "story-completed" ? (
        <TextInput
          mode="outlined"
          label="Minutes (optional)"
          value={form.minutes}
          onChangeText={(minutes) => update({ minutes })}
          keyboardType="number-pad"
          style={styles.input}
        />
      ) : null}
      {form.kind === "game-session" && extras ? (
        <>
          <TextInput
            mode="outlined"
            label="Played on device"
            value={form.playedOn}
            onChangeText={(playedOn) => update({ playedOn })}
            style={styles.input}
          />
          <TextInput
            mode="outlined"
            label="Emulator (optional)"
            value={form.emulator}
            onChangeText={(emulator) => update({ emulator })}
            style={styles.input}
          />
        </>
      ) : null}
      {form.kind === "milestone" ? (
        <TextInput
          mode="outlined"
          label="Milestone label"
          value={form.milestone}
          onChangeText={(milestone) => update({ milestone })}
          style={styles.input}
        />
      ) : null}
      {(title.media === "show" || title.media === "game") && (item?.runs.length ?? 0) > 0 ? (
        <View style={{ marginVertical: 8 }}>
          <Text variant="titleSmall">Choose a run</Text>
          {(item?.runs ?? []).map((run, index) => (
            <Button
              key={run.id}
              mode={
                !form.newRun &&
                (form.selectedRunId === run.id || (!form.selectedRunId && item?.runs.length === 1))
                  ? "contained-tonal"
                  : "outlined"
              }
              onPress={() =>
                update({
                  selectedRunId: run.id,
                  newRun: false,
                  episodeId: nextEpisodeId(title, item, new Date().toISOString(), run.id) ?? "",
                })
              }
            >
              {describeRun(run, index)}
            </Button>
          ))}
          <Button
            mode={form.newRun ? "contained-tonal" : "outlined"}
            onPress={() =>
              update({ selectedRunId: "", newRun: true, episodeId: nextEpisodeId(title) ?? "" })
            }
          >
            Start a new run
          </Button>
          {needsRun ? (
            <HelperText type="error" visible>
              Select a run or start a new one.
            </HelperText>
          ) : null}
        </View>
      ) : title.media === "movie" && !!item?.runs.some((run) => run.movieViewed) ? (
        <Checkbox.Item
          label="Start a new run / rewatch"
          status={form.newRun ? "checked" : "unchecked"}
          onPress={() => update({ newRun: !form.newRun })}
        />
      ) : null}
      <LogDate day={form.day} onChange={(day) => update({ day })} />
      <LogRating
        rating={form.rating}
        liked={form.liked}
        onChange={(rating) => update({ rating })}
        onLike={() => update({ liked: !form.liked })}
      />
      <ChoiceRow
        value={form.audience}
        onChange={(audience: Draft["audience"]) => update({ audience })}
        choices={[
          { value: "private", label: "Private" },
          { value: "friends", label: "Friends" },
          { value: "public", label: "Public" },
        ]}
      />
      <Text style={styles.metadata}>
        {form.audience === "private"
          ? "Private journal"
          : form.audience === "public"
            ? "This log and note will be visible publicly."
            : "Only accepted friends can see this log."}
      </Text>
      <View style={sheet.actions}>
        <Button
          compact
          icon="pencil-outline"
          accessibilityState={{ expanded: extras }}
          onPress={() => setExtras(!extras)}
        >
          {extras ? "Less" : form.note ? "Edit note" : "Add details"}
        </Button>
        <Button
          compact
          icon="clock-outline"
          onPress={() => {
            setTimer(!timer);
            selectKind(timer ? choices[0].value : "session-started");
          }}
        >
          {timer ? "Back to log" : "Track session"}
        </Button>
      </View>
      {extras && (
        <>
          <TextInput
            mode="outlined"
            label="A note for your journal (optional)"
            multiline
            value={form.note}
            onChangeText={(note) => update({ note })}
            maxLength={4000}
            style={styles.input}
          />
          <Checkbox.Item
            label="Hide note as a spoiler"
            status={form.hideSpoilers ? "checked" : "unchecked"}
            onPress={() => update({ hideSpoilers: !form.hideSpoilers })}
          />
        </>
      )}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.error }}>
          {error}
        </Text>
      ) : null}
      <MotionPressable
        accessibilityRole="button"
        disabled={disabled}
        accessibilityState={{ disabled }}
        style={{ opacity: disabled && !busy ? 0.55 : 1 }}
        onPress={save}
      >
        <LinearGradient colors={["#ffaf9c", "#ff806d", "#ff735f"]} style={sheet.primary}>
          {busy && <ActivityIndicator color={colors.ink} />}
          <Text variant="labelLarge" style={{ color: colors.ink }}>
            {saved ? "Saved on this device" : "Save log"}
          </Text>
        </LinearGradient>
      </MotionPressable>
    </View>
  );
}
type titleChoice = { value: Draft["kind"]; label: string };

const sheet = StyleSheet.create({
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 12,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#86588f",
    borderTopColor: "#f3dfff88",
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-evenly",
  },
  primary: {
    flexDirection: "row",
    gap: 8,
    minHeight: 52,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#ff735f",
    borderTopColor: "#ffcaba",
  },
});
