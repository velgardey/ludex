import React, { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { randomUUID } from "expo-crypto";
import { Button, Text, TextInput } from "react-native-paper";
import type { Activity, Reply } from "@ludex/domain";
import { useLudex } from "../state";
import { SessionSpread } from "../features/feed/SessionSpread";
import { styles } from "../ui";
export default function ActivityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client, preview, session, setNotice } = useLudex();
  const [activity, setActivity] = useState<Activity | null>(null);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const load = () =>
    Promise.all([
      client.readActivity(id).then(setActivity),
      client.readReplies(id).then(setReplies),
    ]);
  useEffect(() => {
    if (preview) {
      setLoading(false);
      setActivity(preview.feed.items.find((a) => a.id === id) ?? null);
      return;
    }
    load()
      .catch((e) => setNotice(String(e)))
      .finally(() => setLoading(false));
  }, [id]);
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        styles.content,
        { paddingTop: 20, paddingBottom: 40 },
      ]}
    >
      {activity ? (
        <SessionSpread activity={activity} />
      ) : (
        <Text>
          {loading ? "Opening conversation…" : "This activity is unavailable."}
        </Text>
      )}
      {replies.map((r) => (
        <View key={r.id} style={styles.glass}>
          <Text variant="titleSmall">{r.author.displayName}</Text>
          <Text selectable>
            {r.detailHidden ? "Spoiler reply concealed" : r.text}
          </Text>
        </View>
      ))}
      {activity && session && !preview ? (
        <>
          <TextInput
            multiline
            label="Reply (up to 2,000 characters)"
            value={text}
            onChangeText={setText}
            maxLength={2000}
            style={styles.input}
          />
          <Button
            mode="contained"
            loading={busy}
            disabled={busy || !text.trim()}
            onPress={async () => {
              setBusy(true);
              try {
                await client.addReply({
                  commandId: randomUUID(),
                  activityId: id,
                  text,
                  spoiler: { kind: "none" },
                });
                setText("");
                await load();
              } catch (e) {
                setNotice(String(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            Send reply
          </Button>
          <Button
            onPress={() =>
              client
                .reportContent({ targetId: id, reason: "spoiler" })
                .then(() => setNotice("Reported for moderator review"))
                .catch((e) => setNotice(String(e)))
            }
          >
            Report activity
          </Button>
        </>
      ) : null}
    </ScrollView>
  );
}
