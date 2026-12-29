import React, { useState } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import { Button, Switch, Text, TextInput } from "react-native-paper";
import { LudexError, type CatalogHit } from "@ludex/client";
import { useLudex } from "../state";
import { MotionPressable, styles } from "../ui";
import { colors } from "../theme";

type Message = { role: "user" | "assistant"; text: string };
const starters = {
  movie: "What should I listen for in the score?",
  show: "What should I watch for in the first episode?",
  game: "Any tips for my first hour?",
};
const maxLength = 1500;

function failure(cause: unknown) {
  if (cause instanceof LudexError) {
    if (cause.code === "allowance-exhausted") return "You’ve used today’s AI allowance.";
    if (cause.code === "assistant-context-too-long") return "Clear this chat and try a shorter question.";
    if (cause.status === 401) return "Sign in again to chat.";
    if (cause.status === 403) return "Check your cloud context permission in Companion.";
    if (cause.status === 429) return "Please wait a moment before trying again.";
    if (cause.status === 404) return "This title is no longer available.";
    if (cause.status === 503) return "Companion is unavailable right now.";
  }
  return "Couldn’t get a reply. Try again.";
}

export function TitleChat({ title }: { title: CatalogHit }) {
  const { session, ready, preview } = useLudex();
  if (!ready || !session || preview || title.id === "hidden") return null;
  return <ChatPanel key={JSON.stringify([session.user.id, title.id])} title={title} />;
}

function ChatPanel({ title }: { title: CatalogHit }) {
  const { settings, saveSettings } = useLudex();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const preferences = settings.notificationPreferences;
  const prefs = preferences && typeof preferences === "object" ? preferences : {};
  const consent = "aiCloudConsent" in prefs && prefs.aiCloudConsent === true;

  async function enable() {
    setSaving(true);
    setFailed(false);
    try {
      await saveSettings({
        ...settings,
        notificationPreferences: { ...prefs, aiCloudConsent: true },
      });
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ marginTop: 12 }}>
      <Button
        mode="outlined"
        icon="chat-outline"
        accessibilityState={{ expanded: open }}
        contentStyle={{ minHeight: 48 }}
        onPress={() => setOpen(!open)}
      >
        {open ? "Close chat" : "Ask about this title"}
      </Button>
      {open && (
        <View style={{ paddingTop: 16, gap: 12 }}>
          <Text variant="titleMedium" accessibilityRole="header">Ask about {title.title}</Text>
          {consent ? <Conversation title={title} /> : (
            <>
              <Text>
                This sends the title, your question and recent messages to Azure AI.
                Enabling cloud context also lets Companion use relevant journal details.
              </Text>
              <Button mode="contained" disabled={saving} loading={saving} onPress={enable}>
                Enable cloud context
              </Button>
              {failed && <Text accessibilityRole="alert">Couldn’t save your preference. Try again.</Text>}
            </>
          )}
        </View>
      )}
    </View>
  );
}

function Conversation({ title }: { title: CatalogHit }) {
  const [spoilers, setSpoilers] = useState(false);
  return (
    <>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text>Allow spoilers</Text>
          <Text style={styles.metadata}>Changing this setting or closing chat clears the conversation.</Text>
        </View>
        <Switch accessibilityLabel="Allow spoilers" value={spoilers} onValueChange={setSpoilers} />
      </View>
      <Thread key={String(spoilers)} title={title} spoilers={spoilers} />
    </>
  );
}

function Thread({ title, spoilers }: { title: CatalogHit; spoilers: boolean }) {
  const { client } = useLudex();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function send() {
    const text = draft.trim();
    if (!text || text.length > maxLength || sending) return;
    setSending(true);
    setError("");
    try {
      const reply = await client.request<{ text: string }>("/assistant/title-chat", {
        titleId: title.id, text, requestId: randomUUID(), spoilers, history: messages.slice(-12),
      });
      if (!reply.text?.trim()) throw new Error("Missing reply");
      setMessages([...messages, { role: "user", text }, { role: "assistant", text: reply.text }]);
      setDraft("");
    } catch (cause) {
      setError(failure(cause));
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      {messages.map((message, index) => (
        <View key={index} accessibilityLiveRegion="polite">
          <Text style={[styles.metadata, { color: message.role === "user" ? colors.orchid : colors.lime }]}>
            {message.role === "user" ? "You" : "Luna · AI"}
          </Text>
          <Text selectable variant="bodyLarge">{message.text}</Text>
        </View>
      ))}
      {!messages.length && !draft && (
        <MotionPressable
          accessibilityRole="button"
          onPress={() => setDraft(starters[title.media])}
          style={{ padding: 14, borderRadius: 16, backgroundColor: colors.surface }}
          accessibilityHint="Fills in a question for you to edit"
        >
          <Text style={{ color: colors.coral }}>{starters[title.media]}</Text>
        </MotionPressable>
      )}
      <TextInput
        multiline
        mode="outlined"
        label="Your question"
        accessibilityLabel="Your question"
        maxLength={maxLength}
        value={draft}
        onChangeText={setDraft}
        disabled={sending}
      />
      {error && <Text accessibilityRole="alert" style={{ color: colors.error }}>{error}</Text>}
      <View style={styles.row}>
        {messages.length > 0 && (
          <Button disabled={sending} onPress={() => { setMessages([]); setError(""); }}>Clear chat</Button>
        )}
        <Button mode="contained" style={{ flex: 1 }} disabled={sending || !draft.trim()} loading={sending} onPress={send}>
          {sending ? "Asking…" : "Send"}
        </Button>
      </View>
    </>
  );
}
