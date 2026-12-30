import React, { useState } from "react";
import { View } from "react-native";
import { Button, Switch, Text, TextInput } from "react-native-paper";
import { randomUUID } from "expo-crypto";
import { readAchievement, recordAchievement, type CatalogHit } from "@ludex/domain";
import { useLudex } from "../state";
import { styles } from "../ui";
import { colors } from "../theme";

export function GameAchievements({ title }: { title: CatalogHit }) {
  const { session, preview, ready } = useLudex();
  if (!ready || !session || preview || title.media !== "game" || title.id === "hidden") return null;
  return <Tracker key={JSON.stringify([session.user.id, title.id])} title={title} />;
}

function Tracker({ title }: { title: CatalogHit }) {
  const { queue, library, pending } = useLudex();
  const [name, setName] = useState("");
  const [hardcore, setHardcore] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const item = library.find(entry => entry.titleId === title.id);
  const keys = item?.achievementIds ?? [];
  const waiting = pending.some(entry => entry.status === "pending" && entry.payload.titleId === title.id);

  async function add() {
    if (busy || waiting) return;
    setBusy(true);
    setError("");
    try {
      const command = recordAchievement(title, item, name, hardcore ? "hardcore" : "casual", randomUUID());
      await queue("progress", command);
      setName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t record this achievement.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 12, marginVertical: 18 }}>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <Text variant="titleLarge" accessibilityRole="header">Achievements</Text>
        <Text variant="labelLarge" style={{ color: colors.lime }}>{keys.length} earned</Text>
      </View>
      {keys.length > 0 && (
        <Button mode="outlined" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)}>
          {expanded ? "Hide achievements" : "View earned achievements"}
        </Button>
      )}
      {expanded && keys.map(key => {
        const achievement = readAchievement(key);
        return (
          <View key={key}>
            <Text variant="titleSmall">{achievement.name}</Text>
            <Text style={styles.metadata}>
              {achievement.manual ? "Manual" : "Provider ID"}{achievement.mode ? ` · ${achievement.mode}` : ""}
            </Text>
          </View>
        );
      })}
      <TextInput mode="outlined" label="Achievement name" accessibilityLabel="Achievement name"
        value={name} onChangeText={setName} maxLength={120} editable={!busy} />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ flex: 1 }}>Hardcore mode</Text>
        <Switch value={hardcore} onValueChange={setHardcore} disabled={busy} accessibilityLabel="Hardcore mode" />
      </View>
      <Text style={styles.metadata}>
        Manual entries are private. Story completion is tracked separately.
      </Text>
      {error ? <Text accessibilityRole="alert" style={{ color: colors.error }}>{error}</Text> : null}
      <Button mode="contained-tonal" icon="trophy-outline" loading={busy}
        contentStyle={{ minHeight: 48 }} onPress={add} disabled={!name.trim() || busy || waiting}>
        {waiting ? "Waiting for game sync" : "Add achievement"}
      </Button>
    </View>
  );
}
