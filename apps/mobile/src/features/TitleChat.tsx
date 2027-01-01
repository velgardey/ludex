import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { Bubble, chat, Composer, LunaMark } from "./ChatUI";
import { randomUUID } from "expo-crypto";
import { Button, Switch, Text } from "react-native-paper";
import { LudexError, type CatalogHit } from "@ludex/client";
import { useLudex } from "../state";
import { MotionPressable, ScriptHeading } from "../ui";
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
    if (cause.code === "assistant-context-too-long")
      return "Clear this chat and try a shorter question.";
    if (cause.status === 401) return "Sign in again to chat.";
    if (cause.status === 403)
      return "Check your cloud context permission in Companion.";
    if (cause.status === 429)
      return "Please wait a moment before trying again.";
    if (cause.status === 404) return "This title is no longer available.";
    if (cause.status === 503) return "Companion is unavailable right now.";
  }
  return "Couldn’t get a reply. Try again.";
}

export function TitleChat({ title }: { title: CatalogHit }) {
  const { session, ready, preview } = useLudex();
  if (!ready || !session || preview || title.id === "hidden") return null;
  return (
    <ChatPanel
      key={JSON.stringify([session.user.id, title.id])}
      title={title}
    />
  );
}

function ChatPanel({ title }: { title: CatalogHit }) {
  const { settings, saveSettings, reducedMotion } = useLudex();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [recheck, setRecheck] = useState(false);
  const [failed, setFailed] = useState(false);
  const preferences = settings.notificationPreferences;
  const prefs =
    preferences && typeof preferences === "object" ? preferences : {};
  const consent = "aiCloudConsent" in prefs && prefs.aiCloudConsent === true;

  async function enable() {
    setSaving(true);
    setFailed(false);
    try {
      await saveSettings({
        notificationPreferences: { ...prefs, aiCloudConsent: true },
      });
      setRecheck(false);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <MotionPressable
        style={[chat.glass, chat.row, { marginTop: 12 }]}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
      >
        <LunaMark size={44} />
        <View style={{ flex: 1 }}>
          <Text style={chat.body}>Ask about this title</Text>
          <Text style={chat.meta}>Luna · AI chat with spoiler controls</Text>
        </View>
        <Text style={{ color: colors.coral, fontSize: 22 }}>↗</Text>
      </MotionPressable>
      {open && (
        <Modal
          visible
          animationType={reducedMotion ? "none" : "slide"}
          onRequestClose={() => setOpen(false)}
        >
          <SafeAreaView style={chat.page}>
            <KeyboardAvoidingView
              style={chat.page}
              behavior={Platform.OS === "ios" ? "padding" : undefined}
            >
              <LinearGradient
                colors={["#552954", colors.ink, "#21132c"]}
                style={chat.page}
              >
                <View style={[chat.row, { padding: 12 }]}>
                  <LunaMark />
                  <View style={{ flex: 1 }}>
                    <Text style={chat.meta}>Luna · AI chat</Text>
                    <Text
                      style={chat.body}
                      numberOfLines={2}
                      accessibilityRole="header"
                    >
                      {title.title}
                    </Text>
                  </View>
                  <Button
                    textColor={colors.pearl}
                    onPress={() => setOpen(false)}
                  >
                    Close chat
                  </Button>
                </View>
                {consent && !recheck ? (
                  <Conversation
                    title={title}
                    onConsentLost={() => setRecheck(true)}
                  />
                ) : (
                  <ScrollView contentContainerStyle={chat.thread}>
                    <View style={chat.glass}>
                      <ScriptHeading text="Talk with Luna" />
                      <Text style={chat.body}>
                        Azure AI receives this title, your question and recent
                        messages. Cloud replies also let your journal companion
                        use relevant entries and notes. Turn them off any time
                        in Luna’s privacy menu.
                      </Text>
                      <Button
                        mode="contained"
                        disabled={saving}
                        loading={saving}
                        onPress={enable}
                      >
                        Enable cloud context
                      </Button>
                      {failed && (
                        <Text accessibilityRole="alert">
                          Couldn’t save your preference. Try again.
                        </Text>
                      )}
                    </View>
                  </ScrollView>
                )}
              </LinearGradient>
            </KeyboardAvoidingView>
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}

function Conversation({
  title,
  onConsentLost,
}: {
  title: CatalogHit;
  onConsentLost: () => void;
}) {
  const [spoilers, setSpoilers] = useState(false);
  return (
    <>
      <View style={[chat.row, { paddingHorizontal: 16, paddingBottom: 8 }]}>
        <View style={{ flex: 1 }}>
          <Text style={chat.body}>
            {spoilers ? "Discuss the ending" : "No spoilers"}
          </Text>
          <Text style={chat.meta}>
            Switching modes or closing clears this chat.
          </Text>
        </View>
        <Switch
          accessibilityLabel="Allow spoilers"
          value={spoilers}
          onValueChange={setSpoilers}
        />
      </View>
      <Thread
        key={String(spoilers)}
        title={title}
        spoilers={spoilers}
        onConsentLost={onConsentLost}
      />
    </>
  );
}

function Thread({
  title,
  spoilers,
  onConsentLost,
}: {
  title: CatalogHit;
  spoilers: boolean;
  onConsentLost: () => void;
}) {
  const { client, reducedMotion } = useLudex();
  const thread = React.useRef<ScrollView>(null);
  const latest = () =>
    thread.current?.scrollToEnd({ animated: !reducedMotion });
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
      const reply = await client.request<{ text: string }>(
        "/assistant/title-chat",
        {
          titleId: title.id,
          text,
          requestId: randomUUID(),
          spoilers,
          history: messages.slice(-12),
        },
      );
      if (!reply.text?.trim()) throw new Error("Missing reply");
      setMessages([
        ...messages,
        { role: "user", text },
        { role: "assistant", text: reply.text },
      ]);
      setDraft("");
    } catch (cause) {
      if (
        cause instanceof LudexError &&
        cause.code === "cloud-consent-required"
      )
        onConsentLost();
      else setError(failure(cause));
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <ScrollView
        ref={thread}
        onContentSizeChange={latest}
        onLayout={latest}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={chat.thread}
      >
        {!messages.length && !sending && (
          <>
            <ScriptHeading
              text={
                spoilers ? "Let’s unpack the ending" : "What stayed with you?"
              }
            />
            {(spoilers
              ? [
                  "Why did it end that way?",
                  "What’s another way to read the ending?",
                ]
              : [
                  starters[title.media],
                  "What might I have missed in the opening?",
                ]
            ).map((prompt) => (
              <MotionPressable
                key={prompt}
                accessibilityRole="button"
                style={[chat.glass, chat.row]}
                onPress={() => setDraft(prompt)}
                accessibilityHint="Fills in a question for you to edit"
              >
                <Text style={[chat.body, { flex: 1 }]}>{prompt}</Text>
                <Text style={{ color: colors.coral }}>↗</Text>
              </MotionPressable>
            ))}
          </>
        )}
        {messages.map((message, index) => (
          <Bubble
            key={index}
            user={message.role === "user"}
            text={message.text}
          />
        ))}
        {sending && (
          <>
            <Bubble user text={draft.trim()} />
            <Text style={chat.meta} accessibilityLiveRegion="polite">
              Luna is typing…
            </Text>
          </>
        )}
        {error && (
          <Text accessibilityRole="alert" style={{ color: colors.error }}>
            {error}
          </Text>
        )}
        {!!messages.length && !sending && (
          <Button
            onPress={() => {
              setMessages([]);
              setError("");
            }}
          >
            Clear chat
          </Button>
        )}
      </ScrollView>
      <Composer
        draft={draft}
        change={setDraft}
        send={send}
        sending={sending}
        placeholder="Ask Luna…"
        label="Your question"
        maxLength={maxLength}
      />
    </>
  );
}
