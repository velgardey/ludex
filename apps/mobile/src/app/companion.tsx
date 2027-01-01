import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { router } from "expo-router";
import * as Crypto from "expo-crypto";
import { Button, Text, TextInput } from "react-native-paper";
import { LudexError, type Session } from "@ludex/client";
import {
  createAssistantClient,
  type AssistantAction,
  type AssistantMessage,
  type AssistantRequest,
  type AssistantState,
} from "../../../../packages/client/src/assistant.ts";
import { useLudex } from "../state";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { MotionPressable, ScriptHeading } from "../ui";
import { Bubble, chat, Composer, LunaMark } from "../features/ChatUI";
import { colors, font, type } from "../theme";

const prompts = [
  "I watched Better Call Saul through episode 3",
  "What should I watch next from my library?",
  "Find a clever heist film",
];

export default function Companion() {
  const {
    client,
    ready,
    session,
    reducedMotion,
    refresh,
    settings,
    saveSettings,
  } = useLudex();
  return (
    <Conversation
      key={session?.user.id ?? "guest"}
      client={client}
      ready={ready}
      session={session}
      reducedMotion={reducedMotion}
      refresh={refresh}
      settings={settings}
      saveSettings={saveSettings}
    />
  );
}

function Conversation({
  client,
  ready,
  session,
  reducedMotion,
  refresh,
  settings,
  saveSettings,
}: {
  client: AssistantRequest;
  ready: boolean;
  session: Session | null;
  reducedMotion: boolean;
  refresh: (replace?: boolean) => Promise<void>;
  settings: Record<string, unknown>;
  saveSettings: ReturnType<typeof useLudex>["saveSettings"];
}) {
  const assistant = useMemo(() => createAssistantClient(client), [client]);
  const [state, setState] = useState<AssistantState | null>(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [authExpired, setAuthExpired] = useState(false);
  const [notice, setNotice] = useState("");
  const [savingConsent, setSavingConsent] = useState(false);
  const requestVersion = useRef(0);
  const conversation = useRef<ScrollView>(null);

  const refreshState = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setError("");
    try {
      const next = await assistant.readState();
      if (version === requestVersion.current) {
        setState(next);
        setAuthExpired(false);
      }
      return version === requestVersion.current;
    } catch (cause) {
      if (version === requestVersion.current) {
        setError(
          errorText(cause, "Your saved conversation could not be loaded."),
        );
        setAuthExpired(isAuthError(cause));
      }
      return false;
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [assistant]);

  useEffect(() => {
    requestVersion.current++;
    if (ready && session) void refreshState();
    const currentRequest = requestVersion;
    return () => {
      currentRequest.current++;
    };
  }, [ready, refreshState, session?.user.id]);

  const messages = Array.isArray(state?.messages) ? state.messages : [];
  const [showPrivacy, setShowPrivacy] = useState(false);
  const busy = sending || loading || savingConsent || busyAction !== null;
  const unavailable = state?.status === "disabled";
  const cloudConsent = state?.cloudConsent === true;

  const scrollToLatest = () => {
    conversation.current?.scrollToEnd({ animated: !reducedMotion });
  };

  async function send() {
    const text = draft.trim();
    if (!session || !state || !text || busy || unavailable) return;
    setError("");
    setAuthExpired(false);
    setNotice("");
    setSending(true);
    try {
      const response = await assistant.sendMessage(text, Crypto.randomUUID());
      const status = recordValue(response)?.status;
      if (status === "rejected" || status === "conflict") {
        await refreshState();
        setError(
          responseMessage(
            response,
            "That message didn’t go through. Your journal has not changed.",
          ),
        );
        setAuthExpired(false);
        return;
      }
      const { message, assistantMessage } = response;
      if (message?.id && assistantMessage?.id) {
        setState({
          ...state,
          messages: [...messages, message, assistantMessage].slice(-100),
        });
      } else if (!(await refreshState())) {
        setNotice("Message sent. Refresh the conversation to see the reply.");
      }
      setDraft("");
    } catch (cause) {
      setError(errorText(cause, "Your message could not be sent."));
      setAuthExpired(isAuthError(cause));
    } finally {
      setSending(false);
    }
  }

  async function toggleCloudConsent() {
    if (!state || savingConsent) return;
    setSavingConsent(true);
    setError("");
    try {
      const preferences = recordValue(settings.notificationPreferences) ?? {};
      await saveSettings({
        notificationPreferences: {
          ...preferences,
          aiCloudConsent: !cloudConsent,
        },
      });
      if (await refreshState()) setShowPrivacy(false);
    } catch (cause) {
      setError(
        errorText(cause, "Your cloud context preference could not be saved."),
      );
    } finally {
      setSavingConsent(false);
    }
  }

  function confirmReset() {
    Alert.alert(
      "Clear your conversation?",
      "This clears your saved conversation and search memory.",
      [
        { text: "Keep conversation", style: "cancel" },
        {
          text: "Clear conversation",
          style: "destructive",
          onPress: () => {
            void (async () => {
              setError("");
              try {
                await assistant.resetConversation();
                await refreshState();
                setNotice("Conversation and search memory cleared.");
              } catch (cause) {
                setError(
                  errorText(cause, "Your conversation could not be cleared."),
                );
              }
            })();
          },
        },
      ],
    );
  }

  async function decide(
    action: AssistantAction,
    decision: "confirm" | "reject",
    rating?: number,
  ) {
    setBusyAction(action.id);
    setError("");
    setAuthExpired(false);
    setNotice("");
    try {
      const response =
        decision === "confirm"
          ? await assistant.confirmAction(action.id, rating)
          : await assistant.rejectAction(action.id);
      const status = recordValue(response)?.status;
      if (
        (status === "rejected" && decision === "confirm") ||
        status === "conflict" ||
        (status === "confirmed" && decision === "reject")
      ) {
        await refreshState();
        setError(
          responseMessage(
            response,
            "That action was not accepted. Your journal has not changed.",
          ),
        );
        setAuthExpired(false);
        return;
      }
      if (status === "pending") {
        await refreshState();
        setNotice(
          "That action is still pending. Your journal has not changed yet.",
        );
        return;
      }
      if (decision === "confirm" && status === "confirmed") {
        try {
          await refresh(true);
        } catch {
          await refreshState();
          setNotice(
            "Action confirmed. Your conversation is refreshed, but the library could not reload.",
          );
          return;
        }
      }
      if (await refreshState())
        setNotice(
          decision === "confirm"
            ? "Confirmed. Your journal is up to date."
            : "Suggestion dismissed.",
        );
    } catch (cause) {
      await refreshState();
      setError(errorText(cause, "That action could not be completed."));
      setAuthExpired(isAuthError(cause));
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <SafeAreaView style={chat.page} edges={["bottom"]}>
      <KeyboardAvoidingView
        style={chat.page}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 88 : 0}
      >
        <LinearGradient
          colors={["#382042", colors.ink, "#24152e"]}
          style={chat.page}
        >
          {state && (
            <View style={[chat.row, { paddingHorizontal: 16 }]}>
              <LunaMark />
              <Text style={[chat.meta, { flex: 1 }]}>
                {unavailable
                  ? "Unavailable"
                  : state.status !== "ready"
                    ? "Journal search only"
                    : cloudConsent
                      ? "Luna · AI companion"
                      : "Cloud replies off"}
              </Text>
              <Button
                disabled={busy}
                onPress={() => setShowPrivacy(!showPrivacy)}
                accessibilityState={{ expanded: showPrivacy }}
              >
                {showPrivacy ? "Close" : "Privacy"}
              </Button>
            </View>
          )}
          {state &&
            (showPrivacy || (state.status === "ready" && !cloudConsent)) && (
              <View style={[chat.glass, { marginHorizontal: 14, padding: 12 }]}>
                <Text style={chat.meta}>
                  Cloud replies share messages and relevant journal entries,
                  including notes, with Azure AI. You can still log episode
                  progress with cloud replies off.
                </Text>
                <View style={[chat.row, { flexWrap: "wrap" }]}>
                  {state.status === "ready" && (
                    <Button
                      mode={cloudConsent ? "outlined" : "contained"}
                      loading={savingConsent}
                      disabled={busy}
                      onPress={toggleCloudConsent}
                    >
                      {cloudConsent ? "Turn AI off" : "Enable AI replies"}
                    </Button>
                  )}
                  {showPrivacy && (
                    <Button disabled={busy} onPress={confirmReset}>
                      Clear chat
                    </Button>
                  )}
                </View>
              </View>
            )}
          <ScrollView
            ref={conversation}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={chat.thread}
            onLayout={() => {
              if (messages.length) scrollToLatest();
            }}
            onContentSizeChange={() => {
              if (messages.length || sending || error) scrollToLatest();
            }}
          >
            {!messages.length && !loading && (
              <View style={{ gap: 12 }}>
                <ScriptHeading text="Tell me what you watched" />
                <Text style={chat.body}>
                  Log a show in your own words. Check the episode, add a rating
                  if you like, then confirm to save.
                </Text>
                {!!session &&
                  prompts.map((prompt) => (
                    <MotionPressable
                      key={prompt}
                      accessibilityRole="button"
                      disabled={busy}
                      accessibilityHint="Fills the message for you to edit"
                      style={[chat.glass, chat.row]}
                      onPress={() => setDraft(prompt)}
                    >
                      <Text style={[chat.body, { flex: 1 }]}>{prompt}</Text>
                      <Text style={{ color: colors.coral, fontSize: 20 }}>
                        ↗
                      </Text>
                    </MotionPressable>
                  ))}
              </View>
            )}
            {loading && !state && (
              <Text style={chat.meta}>Opening your conversation…</Text>
            )}
            {messages.map((message) => (
              <MessageCard
                key={message.id}
                message={message}
                onDecide={decide}
                onTitle={(titleId) =>
                  router.push({ pathname: "/title", params: { id: titleId } })
                }
                busyAction={busyAction}
              />
            ))}
            {sending && draft.trim() && (
              <>
                <Bubble user text={draft.trim()} />
                <Text style={chat.meta} accessibilityLiveRegion="polite">
                  Luna is typing…
                </Text>
              </>
            )}
            {notice ? (
              <Text style={local.centerNote} accessibilityLiveRegion="polite">
                {notice}
              </Text>
            ) : null}
            {error ? (
              <View style={local.error} accessibilityRole="alert">
                <Text style={local.errorText}>{error}</Text>
                <Button
                  onPress={() =>
                    authExpired ? router.push("/auth") : void refreshState()
                  }
                  compact
                  accessibilityLabel={
                    authExpired ? "Sign in again" : "Refresh saved conversation"
                  }
                >
                  {authExpired ? "Sign in again" : "Refresh conversation"}
                </Button>
              </View>
            ) : null}
          </ScrollView>
          {session ? (
            <Composer
              draft={draft}
              change={setDraft}
              send={send}
              sending={sending}
              disabled={!state || busy || unavailable || authExpired}
              label="Message Luna"
              maxLength={4000}
              placeholder="Log a title or ask Luna…"
            />
          ) : (
            ready && (
              <Button
                style={{ margin: 18 }}
                mode="contained"
                onPress={() => router.push("/auth")}
              >
                Sign in to continue
              </Button>
            )
          )}
        </LinearGradient>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function MessageCard({
  message,
  onDecide,
  onTitle,
  busyAction,
}: {
  message: AssistantMessage;
  onDecide: (
    action: AssistantAction,
    decision: "confirm" | "reject",
    rating?: number,
  ) => void;
  onTitle: (titleId: string) => void;
  busyAction: string | null;
}) {
  const [score, setScore] = useState("");
  const invalidScore =
    score !== "" &&
    (!Number.isInteger(Number(score) * 2) ||
      Number(score) < 0.5 ||
      Number(score) > 10);
  const user = message.role === "user";
  const citations = Array.isArray(message.citations) ? message.citations : [];
  const actions = Array.isArray(message.actions) ? message.actions : [];
  const parsedTime = new Date(message.createdAt);
  const timeLabel = Number.isNaN(parsedTime.getTime())
    ? ""
    : new Intl.DateTimeFormat(undefined, {
        hour: "numeric",
        minute: "2-digit",
      }).format(parsedTime);

  return (
    <View style={[local.message, user ? local.userMessage : null]}>
      <Bubble
        user={user}
        text={message.text}
        label={[
          user
            ? "You"
            : actions.length
              ? "Luna · Journal"
              : message.fallback
                ? "Journal search"
                : "Luna · AI",
          timeLabel,
        ]
          .filter(Boolean)
          .join("  ·  ")}
      />
      {citations.length ? (
        <View style={local.citations} accessibilityLabel="Sources">
          <Text style={local.sectionLabel}>Sources</Text>
          {citations.map((citation) => (
            <View key={citation.id} style={local.citation}>
              {citation.titleId ? (
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={`Open ${citation.label} in Ludex`}
                  onPress={() => onTitle(citation.titleId!)}
                  style={local.citationLink}
                >
                  <Text style={local.citationLabel}>{citation.label}</Text>
                </Pressable>
              ) : (
                <Text style={local.citationLabel}>{citation.label}</Text>
              )}
              {citation.excerpt ? (
                <Text style={local.citationExcerpt}>{citation.excerpt}</Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {actions.map((action) => (
        <View key={action.id} style={local.action}>
          <Text style={local.actionTitle}>{action.label}</Text>
          <Text style={local.actionSummary}>{action.summary}</Text>
          {action.status === "pending" ? (
            <>
              <Text style={local.actionHint}>
                Nothing changes until you confirm.
              </Text>
              {action.acceptsRating ? (
                <>
                  <TextInput
                    label="Optional rating out of 10"
                    accessibilityLabel="Optional rating out of 10"
                    keyboardType="decimal-pad"
                    mode="outlined"
                    dense
                    value={score}
                    onChangeText={(text) =>
                      setScore(text.replace(",", ".").trim())
                    }
                    error={invalidScore}
                    disabled={busyAction !== null}
                  />
                  {invalidScore ? (
                    <Text style={local.actionHint}>
                      Use 0.5 to 10 in half-point steps.
                    </Text>
                  ) : null}
                </>
              ) : null}
              <View style={local.actionButtons}>
                <Button
                  mode="contained"
                  compact
                  onPress={() =>
                    onDecide(
                      action,
                      "confirm",
                      action.acceptsRating && score ? Number(score) : undefined,
                    )
                  }
                  disabled={
                    busyAction !== null ||
                    (action.acceptsRating && invalidScore)
                  }
                  accessibilityLabel={`Confirm ${action.label}`}
                >
                  Confirm
                </Button>
                <Button
                  mode="outlined"
                  compact
                  onPress={() => onDecide(action, "reject")}
                  disabled={busyAction !== null}
                  accessibilityLabel={`Dismiss ${action.label}`}
                >
                  Dismiss
                </Button>
              </View>
            </>
          ) : (
            <Text style={local.actionHint} accessibilityLiveRegion="polite">
              {action.status === "confirmed" ? "Confirmed" : "Dismissed"}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}

function recordValue(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

function responseMessage(value: unknown, fallback: string) {
  const message = recordValue(value)?.message;
  return typeof message === "string" ? message : fallback;
}

function errorText(cause: unknown, fallback: string) {
  if (cause instanceof LudexError) {
    if (cause.status === 401 || cause.status === 403)
      return "Your Ludex session has expired. Sign in again to continue.";
    if (cause.status === 429)
      return "That message didn’t go through. Your saved conversation is still here.";
    return cause.message || fallback;
  }
  return cause instanceof Error ? cause.message : fallback;
}

function isAuthError(cause: unknown) {
  return (
    cause instanceof LudexError &&
    (cause.status === 401 || cause.status === 403)
  );
}

const local = StyleSheet.create({
  centerNote: { ...chat.meta, textAlign: "center" },
  message: {
    alignSelf: "flex-start" as const,
    width: "92%" as const,
    marginVertical: 6,
    gap: 7,
  },
  userMessage: {
    alignSelf: "flex-end" as const,
    alignItems: "flex-end" as const,
  },
  citations: { gap: 6, paddingLeft: 2 },
  sectionLabel: {
    ...font.semibold,
    color: colors.muted,
    fontSize: 9,
    letterSpacing: 1,
    textTransform: "uppercase" as const,
  },
  citation: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderLeftWidth: 2,
    borderLeftColor: colors.orchid,
    backgroundColor: colors.surface,
  },
  citationLink: { minHeight: 48, justifyContent: "center" as const },
  citationLabel: {
    ...font.medium,
    color: colors.pearl,
    fontSize: 13,
    lineHeight: 19,
  },
  citationExcerpt: {
    ...type.body,
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 3,
  },
  action: {
    padding: 11,
    borderWidth: 1,
    borderColor: colors.outline,
    borderRadius: 22,
    backgroundColor: colors.raised,
  },
  actionTitle: {
    ...font.semibold,
    color: colors.pearl,
    fontSize: 16,
    marginBottom: 4,
  },
  actionSummary: {
    ...type.body,
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
  },
  actionHint: {
    ...type.metadata,
    color: colors.orchid,
    fontSize: 12,
    marginTop: 5,
  },
  actionButtons: {
    flexDirection: "row" as const,
    flexWrap: "wrap" as const,
    gap: 8,
    marginTop: 8,
  },
  error: {
    padding: 10,
    borderWidth: 1,
    borderColor: colors.error,
    borderRadius: 7,
    backgroundColor: colors.surface,
    marginBottom: 8,
  },
  errorText: {
    ...type.body,
    color: colors.error,
    fontSize: 14,
    lineHeight: 21,
  },
});
