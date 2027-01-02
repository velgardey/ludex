import React, { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Keyboard,
  TextInput,
  Modal,
  Platform,
  ScrollView,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { Bubble, chat, Composer, LunaMark, ChatPrompt } from "./ChatUI";
import { randomUUID } from "expo-crypto";
import { Button, IconButton, Text } from "react-native-paper";
import { LudexError, type CatalogHit } from "@ludex/client";
import { useLudex } from "../state";
import { MotionPressable, ScriptHeading } from "../ui";
import { colors } from "../theme";
import { ChoiceRow } from "./ChoiceRow";

type Message = { role: "user" | "assistant"; text: string };
type Snapshot = { messages: Message[]; draft: string };
type Threads = Partial<Record<"safe" | "ending", Snapshot>>;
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
  const { settings, saveSettings, reducedMotion } = useLudex();
  const [open, setOpen] = useState(false);
  const resume = React.useRef<Threads>({});
  const [saving, setSaving] = useState(false);
  const [recheck, setRecheck] = useState(false);
  const [failed, setFailed] = useState(false);
  const preferences = settings.notificationPreferences;
  const prefs = preferences && typeof preferences === "object" ? preferences : {};
  const consent = "aiCloudConsent" in prefs && prefs.aiCloudConsent === true;

  React.useEffect(() => {
    if (!consent || recheck) resume.current = {};
  }, [consent, recheck]);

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
              <LinearGradient colors={["#552954", colors.ink, "#21132c"]} style={chat.shell}>
                <View style={[chat.row, chat.bar]}>
                  <LunaMark />
                  <View style={{ flex: 1 }}>
                    <Text style={chat.meta}>Luna · AI chat</Text>
                    <Text style={chat.body} numberOfLines={2} accessibilityRole="header">
                      {title.title}
                    </Text>
                  </View>
                  <IconButton
                    icon="close"
                    iconColor={colors.pearl}
                    accessibilityLabel="Close chat"
                    onPress={() => setOpen(false)}
                  />
                </View>
                {consent && !recheck ? (
                  <Conversation
                    title={title}
                    resume={resume}
                    onConsentLost={() => setRecheck(true)}
                  />
                ) : (
                  <ScrollView contentContainerStyle={chat.thread}>
                    <View style={chat.glass}>
                      <ScriptHeading text="Talk with Luna" />
                      <Text style={chat.body}>
                        Azure AI receives this title, your question and recent messages. Cloud
                        replies also let your journal companion use relevant entries and notes. Turn
                        them off any time in Luna’s privacy menu.
                      </Text>
                      <Button mode="contained" disabled={saving} loading={saving} onPress={enable}>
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
  resume,
}: {
  title: CatalogHit;
  onConsentLost: () => void;
  resume: React.RefObject<Threads>;
}) {
  const [spoilers, setSpoilers] = useState(false);
  return (
    <>
      <View style={{ paddingHorizontal: 10, paddingVertical: 6 }}>
        <ChoiceRow
          value={spoilers ? "ending" : "safe"}
          choices={[
            { value: "safe", label: "No spoilers" },
            { value: "ending", label: "Discuss the ending" },
          ]}
          onChange={(value) => setSpoilers(value === "ending")}
        />
      </View>
      <Thread
        key={String(spoilers)}
        title={title}
        spoilers={spoilers}
        resume={resume}
        onConsentLost={onConsentLost}
      />
    </>
  );
}

function Thread({
  title,
  spoilers,
  onConsentLost,
  resume,
}: {
  title: CatalogHit;
  spoilers: boolean;
  onConsentLost: () => void;
  resume: React.RefObject<Threads>;
}) {
  const { client, reducedMotion } = useLudex();
  const thread = React.useRef<ScrollView>(null);
  const latest = () => thread.current?.scrollToEnd({ animated: !reducedMotion });
  const mode = spoilers ? "ending" : "safe";
  const input = React.useRef<TextInput>(null);
  const [messages, setMessages] = useState<Message[]>(() => resume.current[mode]?.messages ?? []);
  const [draft, setDraft] = useState(() => resume.current[mode]?.draft ?? "");
  React.useEffect(() => {
    resume.current[mode] = { messages, draft };
  }, [messages, draft, mode, resume]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function send() {
    const text = draft.trim();
    if (!text || text.length > maxLength || sending) return;
    Keyboard.dismiss();
    setSending(true);
    setError("");
    try {
      const reply = await client.request<{ text: string }>("/assistant/title-chat", {
        titleId: title.id,
        text,
        requestId: randomUUID(),
        spoilers,
        history: messages.slice(-12),
      });
      if (!reply.text?.trim()) throw new Error("Missing reply");
      setMessages([...messages, { role: "user", text }, { role: "assistant", text: reply.text }]);
      setDraft("");
    } catch (cause) {
      if (cause instanceof LudexError && cause.code === "cloud-consent-required") onConsentLost();
      else setError(failure(cause));
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <ScrollView
        ref={thread}
        onContentSizeChange={() => {
          if (messages.length || sending || error) latest();
        }}
        onLayout={() => {
          if (messages.length || sending || error) latest();
        }}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={chat.thread}
      >
        {!messages.length && !sending && (
          <View style={chat.empty}>
            <LunaMark size={72} />
            <ScriptHeading text={spoilers ? "Let’s unpack the ending" : "What’s on your mind?"} />
            <Text style={chat.intro}>
              {spoilers
                ? "Spoilers are on for this conversation."
                : "Tell Luna where you are so you can talk without jumping ahead."}
            </Text>
            <View style={{ width: "100%", gap: 6 }}>
              {(spoilers
                ? ["Why did it end that way?", "What’s another way to read the ending?"]
                : [starters[title.media], "What might I have missed in the opening?"]
              ).map((prompt) => (
                <ChatPrompt
                  key={prompt}
                  text={prompt}
                  onPress={() => {
                    setDraft((draft ? draft + " " + prompt : prompt).slice(0, maxLength));
                    input.current?.focus();
                  }}
                />
              ))}
            </View>
            <Text style={[chat.meta, { textAlign: "center" }]}>
              Separate chats for each mode. Leaving this title clears both.
            </Text>
          </View>
        )}
        {messages.map((message, index) => (
          <Bubble titleChat key={index} user={message.role === "user"} text={message.text} />
        ))}
        {sending && (
          <>
            <Bubble titleChat user text={draft.trim()} />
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
            icon="trash-can-outline"
            onPress={() =>
              Alert.alert("Clear this chat?", "The other spoiler mode will keep its messages.", [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Clear chat",
                  style: "destructive",
                  onPress: () => {
                    setMessages([]);
                    setDraft("");
                    setError("");
                  },
                },
              ])
            }
          >
            Clear chat
          </Button>
        )}
      </ScrollView>
      <Composer
        inputRef={input}
        draft={draft}
        change={(value) => {
          setDraft(value);
          setError("");
        }}
        send={send}
        sending={sending}
        placeholder="Tell me what stuck with you…"
        label="Your question"
        maxLength={maxLength}
      />
    </>
  );
}
