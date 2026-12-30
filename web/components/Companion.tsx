"use client";

import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowClockwise,
  ArrowUp,
  ArrowUpRight,
  MoonStars,
  LockKey,
  Check,
  LinkSimple,
  Sparkle,
  X,
} from "@phosphor-icons/react";
import { LudexError } from "@ludex/client";
import {
  createAssistantClient,
  type AssistantAction,
  type AssistantMessage,
  type AssistantRequest,
  type AssistantState,
} from "../../packages/client/src/assistant.ts";
import Image from "next/image";
import { ArtworkEnabled } from "./Primitives";
import styles from "./Companion.module.css";

const starterPrompts = [
  "What's in progress?",
  "What should I pick up next?",
  "What have I completed?",
];

export function LunaMark() {
  const art = useContext(ArtworkEnabled);
  return (
    <span className={styles.moon} aria-hidden="true">
      <Sparkle size={13} weight="fill" />
      {art ? (
        <Image unoptimized width={96} height={96} alt="" src="/art/luna.webp" />
      ) : (
        <MoonStars size={50} weight="duotone" />
      )}
      <Sparkle size={18} weight="fill" />
    </span>
  );
}

export function Companion({
  client,
  signedIn,
  sessionKey,
  initialPrompt = "",
  onSignIn,
  onTitle,
  onConfirmed,
}: {
  client: AssistantRequest;
  signedIn: boolean;
  sessionKey: string | null;
  initialPrompt?: string;
  onSignIn: () => void;
  onTitle: (titleId: string) => void;
  onConfirmed: () => Promise<void>;
}) {
  const assistant = useMemo(() => createAssistantClient(client), [client]);
  const [state, setState] = useState<AssistantState | null>(null);
  const [draft, setDraft] = useState(() =>
    signedIn ? initialPrompt.slice(0, 1000) : "",
  );
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [authExpired, setAuthExpired] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const threadRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const requestVersion = useRef(0);

  const refreshState = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setLoadError("");
    try {
      const next = await assistant.readState();
      if (version === requestVersion.current) {
        setState(next);
        setLoadError("");
        setAuthExpired(false);
      }
      return version === requestVersion.current;
    } catch (error) {
      if (version === requestVersion.current) {
        setLoadError(
          errorText(error, "Your conversation could not be loaded."),
        );
        setAuthExpired(isAuthError(error));
      }
      return false;
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [assistant]);

  useEffect(() => {
    requestVersion.current++;
    const currentRequest = requestVersion;
    let active = true;
    if (signedIn)
      void Promise.resolve().then(() => {
        if (active) return refreshState();
      });
    return () => {
      active = false;
      currentRequest.current++;
    };
  }, [refreshState, sessionKey, signedIn]);

  useEffect(() => {
    const thread = threadRef.current;
    if (thread) {
      const showLatest = state?.messages?.length || sending || loadError || notice;
      thread.scrollTop = showLatest ? thread.scrollHeight : 0;
    }
  }, [state?.messages, loading, sending, loadError, notice]);

  const messages = Array.isArray(state?.messages) ? state.messages : [];
  const disabled = state?.status === "disabled";
  const busy = loading || sending || saving || busyAction !== null;
  const cloudReady = state?.status === "ready";
  const mode = disabled
    ? "Companion unavailable"
    : state?.status === "allowance-exhausted" && state.cloudConsent
      ? "Cloud limit reached · journal search available"
      : cloudReady && state.cloudConsent
        ? "Cloud replies on"
        : "Journal & catalog search · no cloud replies";

  async function updatePrivacy(reset: boolean) {
    if (!state || busy) return;
    if (
      reset &&
      !window.confirm(
        "Clear your saved conversation and search memory? Your allowance stays the same.",
      )
    )
      return;
    const version = requestVersion.current;
    setSaving(true);
    setLoadError("");
    setNotice("");
    try {
      if (reset) {
        await assistant.resetConversation();
        setState({ ...state, messages: [] });
      } else {
        const prefs = (await client.request("/account/settings")) as {
          notificationPreferences?: Record<string, boolean>;
        };
        if (requestVersion.current !== version) return;
        await client.request("/account/settings", {
          notificationPreferences: {
            ...prefs.notificationPreferences,
            aiCloudConsent: !state.cloudConsent,
          },
        });
        setState({ ...state, cloudConsent: !state.cloudConsent });
      }
      if (requestVersion.current === version) await refreshState();
    } catch (error) {
      setLoadError(
        errorText(
          error,
          reset
            ? "Conversation could not be cleared."
            : "Preference could not be saved.",
        ),
      );
      setAuthExpired(isAuthError(error));
    } finally {
      setSaving(false);
    }
  }

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!signedIn || !state || !text || busy || disabled || authExpired) return;

    setLoadError("");
    setAuthExpired(false);
    setNotice("");
    setSending(true);
    try {
      const result = await assistant.sendMessage(text, crypto.randomUUID());
      const resultStatus = objectValue(result)?.status;
      if (resultStatus === "rejected" || resultStatus === "conflict") {
        await refreshState();
        setLoadError(
          resultMessage(
            result,
            "Your message could not be sent. Your journal has not changed.",
          ),
        );
        setAuthExpired(false);
        return;
      }

      setDraft("");
      if (!(await refreshState()))
        setNotice(
          "Your message was sent, but the saved conversation could not refresh. Use Refresh to check for the reply.",
        );
    } catch (error) {
      setLoadError(errorText(error, "Your message could not be sent."));
      setAuthExpired(isAuthError(error));
    } finally {
      setSending(false);
    }
  }

  async function decide(
    action: AssistantAction,
    decision: "confirm" | "reject",
    rating?: number,
  ) {
    if (busy || authExpired) return;
    setBusyAction(action.id);
    setLoadError("");
    setAuthExpired(false);
    setNotice("");
    try {
      const result =
        decision === "confirm"
          ? await assistant.confirmAction(action.id, rating)
          : await assistant.rejectAction(action.id);
      const resultStatus = objectValue(result)?.status;
      if (
        (resultStatus === "rejected" && decision === "confirm") ||
        resultStatus === "conflict" ||
        (resultStatus === "confirmed" && decision === "reject")
      ) {
        await refreshState();
        setLoadError(
          resultMessage(
            result,
            "That action was not accepted. Your journal has not changed.",
          ),
        );
        setAuthExpired(false);
        return;
      }
      if (resultStatus === "pending") {
        await refreshState();
        setNotice(
          "That action is still pending. Your journal has not changed yet.",
        );
        return;
      }

      if (decision === "confirm" && resultStatus === "confirmed") {
        try {
          await onConfirmed();
        } catch {
          setNotice(
            "Action confirmed. Your conversation is refreshed, but the library could not reload.",
          );
          await refreshState();
          return;
        }
      }

      setNotice(
        decision === "confirm"
          ? "Confirmed. Refreshing your journal…"
          : "Dismissed. Refreshing your conversation…",
      );
      if (await refreshState())
        setNotice(
          decision === "confirm"
            ? "Your journal is up to date."
            : "Suggestion dismissed.",
        );
    } catch (error) {
      await refreshState();
      setLoadError(errorText(error, "That action could not be completed."));
      setAuthExpired(isAuthError(error));
    } finally {
      setBusyAction(null);
    }
  }

  function insertPrompt(prompt: string) {
    setDraft(prompt);
    inputRef.current?.focus();
  }

  return (
    <section className={styles.shell} aria-label="Ludex companion">
      <div className={styles.statusLine}>
        <span role="status" aria-live="polite">
          {!signedIn
            ? "Sign in to open your private conversation"
            : state
              ? mode
              : loading
                ? "Loading your saved conversation…"
                : "Waiting for your conversation"}
        </span>
        {cloudReady &&
        state.cloudConsent &&
        state.allowance &&
        Number.isFinite(state.allowance.remaining) ? (
          <span className={styles.allowance}>
            ${Math.max(0, state.allowance.remaining).toFixed(3)} left
          </span>
        ) : null}
        {signedIn ? (
          <button
            className={styles.refreshButton}
            type="button"
            aria-label="Refresh saved conversation"
            disabled={busy}
            onClick={() => void refreshState()}
          >
            <ArrowClockwise size={14} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        ) : null}
      </div>

      {signedIn && state ? (
        <details className={styles.notice}>
          <summary>
            <LockKey size={15} aria-hidden="true" /> Privacy & saved conversation
          </summary>
          <p>
            Ludex saves this chat to your account. Catalog searches may send
            search terms to catalog providers. When cloud replies are on, Azure
            can process your messages, recent chat and journal entries,
            including notes, to find matches and answer questions.
          </p>
          <div className={styles.actionButtons}>
            {state.cloudConsent || cloudReady ? (
              <button
                className={styles.reject}
                type="button"
                disabled={busy || authExpired}
                onClick={() => void updatePrivacy(false)}
              >
                {state.cloudConsent
                  ? "Turn off cloud context"
                  : "Enable cloud context"}
              </button>
            ) : null}
            <button
              className={styles.reject}
              type="button"
              disabled={busy || authExpired}
              onClick={() => void updatePrivacy(true)}
            >
              Clear conversation & search memory
            </button>
          </div>
        </details>
      ) : null}

      {signedIn ? (
        <>
          <div
            className={styles.thread}
            ref={threadRef}
            role="log"
            aria-label="Saved conversation"
            tabIndex={0}
            aria-live="polite"
            aria-relevant="additions text"
            aria-busy={loading || sending}
          >
            {loading && !state ? (
              <p className={styles.pendingLine} role="status">
                Opening your saved conversation…
              </p>
            ) : null}
            {state && messages.length === 0 ? (
              <div className={styles.empty}>
                <LunaMark />
                <h3>What’s on your mind?</h3>
                <p>
                  Ask about your progress, look up a rating or find a title.
                  Your journal only changes when you confirm.
                </p>
                {!draft.trim() && !disabled && (
                  <div className={styles.prompts} aria-label="Example searches">
                    {starterPrompts.map((prompt) => (
                      <button
                        className={styles.prompt}
                        key={prompt}
                        type="button"
                        onClick={() => insertPrompt(prompt)}
                      >
                        {prompt} <ArrowUpRight size={15} aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
            {messages.map((message) => (
              <Message
                key={message.id}
                message={message}
                onDecide={decide}
                onTitle={onTitle}
                busy={busy || authExpired}
              />
            ))}
            {sending ? (
              <p className={styles.pendingLine} role="status">
                Sending your question…
              </p>
            ) : null}
            {notice ? (
              <p className={styles.pendingLine} role="status">
                {notice}
              </p>
            ) : null}
            {loadError ? (
              <div className={styles.error} role="alert">
                {loadError}
                {!sending ? (
                  <button
                    type="button"
                    onClick={authExpired ? onSignIn : () => void refreshState()}
                  >
                    {authExpired ? "Sign in again" : "Refresh conversation"}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <form className={styles.composer} onSubmit={send}>
            <label className={styles.srOnly} htmlFor="companion-prompt">
              Ask your Ludex companion
            </label>
            <textarea
              className={styles.input}
              id="companion-prompt"
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder={
                disabled
                  ? "Companion unavailable"
                  : "Ask about what to watch or play…"
              }
              maxLength={1000}
              rows={draft.length > 38 ? 2 : 1}
              disabled={sending || disabled || authExpired}
              aria-describedby="companion-input-hint"
            />
            <button
              className={styles.send}
              aria-label={sending ? "Sending…" : "Send"}
              type="submit"
              disabled={
                !draft.trim() || busy || disabled || authExpired || !state
              }
            >
              <ArrowUp size={21} weight="bold" aria-hidden="true" />
            </button>
            <span className={styles.srOnly} id="companion-input-hint">
              Press Enter to send. Press Shift and Enter for a new line. Your
              chat is saved to your account.
            </span>
          </form>
        </>
      ) : (
        <div className={styles.empty}>
          <LunaMark />
          <h3>Your conversation stays with your journal.</h3>
          <p>Sign in to load your saved messages and continue privately.</p>
          <button
            className={`${styles.send} ${styles.signIn}`}
            type="button"
            onClick={onSignIn}
          >
            Sign in to continue
          </button>
        </div>
      )}
    </section>
  );
}

function Message({
  message,
  onDecide,
  onTitle,
  busy,
}: {
  message: AssistantMessage;
  onDecide: (action: AssistantAction, decision: "confirm" | "reject", rating?: number) => void;
  onTitle: (titleId: string) => void;
  busy: boolean;
}) {
  const [score, setScore] = useState("");
  const user = message.role === "user";
  const citations = Array.isArray(message.citations) ? message.citations : [];
  const actions = Array.isArray(message.actions) ? message.actions : [];
  const date = new Date(message.createdAt);
  const timeLabel = Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat(undefined, {
        hour: "numeric",
        minute: "2-digit",
      }).format(date);

  return (
    <article className={`${styles.message} ${user ? styles.messageUser : ""}`}>
      <div className={styles.messageMeta}>
        <span>{user ? "You" : "Ludex companion"}</span>
        {timeLabel ? (
          <time dateTime={message.createdAt}>{timeLabel}</time>
        ) : null}
        {!user && message.fallback ? (
          <span className={styles.fallbackLabel}>
            Search result · no AI reply
          </span>
        ) : null}
      </div>
      <p className={styles.bubble}>{message.text}</p>

      {citations.length ? (
        <div className={styles.citations} aria-label="Sources">
          <span className={styles.citationHeading}>Sources</span>
          {citations.map((citation) => {
            const safeUrl = safeCitationUrl(citation.url);
            const contents = (
              <>
                <span>{citation.label}</span>
                {citation.excerpt ? (
                  <span className={styles.citationExcerpt}>
                    {citation.excerpt}
                  </span>
                ) : null}
              </>
            );
            return citation.titleId ? (
              <button
                className={`${styles.citation} ${styles.citationButton}`}
                key={citation.id}
                type="button"
                onClick={() => onTitle(citation.titleId!)}
                aria-label={`Open ${citation.label} in Ludex`}
              >
                <LinkSimple size={12} aria-hidden="true" /> {contents}
              </button>
            ) : safeUrl ? (
              <a
                className={styles.citation}
                href={safeUrl}
                key={citation.id}
                target="_blank"
                rel="noreferrer"
              >
                <LinkSimple size={12} aria-hidden="true" /> {contents}
              </a>
            ) : (
              <div className={styles.citation} key={citation.id}>
                {contents}
              </div>
            );
          })}
        </div>
      ) : null}

      {actions.map((action) => (
        <div className={styles.action} key={action.id}>
          <strong>{action.label}</strong>
          <p>{action.summary}</p>
          {action.status === "pending" ? (
            <>
              <p className={styles.settled}>
                Nothing changes until you confirm.
              </p>
              {action.acceptsRating ? (
                <label className={styles.actionRating}>
                  Optional rating
                  <select value={score} disabled={busy} onChange={(event) => setScore(event.target.value)}>
                    <option value="">Skip rating</option>
                    {Array.from({ length: 20 }, (_, index) => (20 - index) / 2).map((value) => (
                      <option key={value} value={value}>{value} / 10</option>
                    ))}
                  </select>
                </label>
              ) : null}
              <div className={styles.actionButtons}>
                <button
                  type="button"
                  className={styles.confirm}
                  disabled={busy}
                  onClick={() => onDecide(action, "confirm", action.acceptsRating && score ? Number(score) : undefined)}
                >
                  <Check size={13} aria-hidden="true" /> Confirm
                </button>
                <button
                  type="button"
                  className={styles.reject}
                  disabled={busy}
                  onClick={() => onDecide(action, "reject")}
                >
                  <X size={13} aria-hidden="true" /> Dismiss
                </button>
              </div>
            </>
          ) : (
            <p className={styles.settled} role="status">
              {action.status === "confirmed" ? "Confirmed" : "Dismissed"}
            </p>
          )}
        </div>
      ))}
    </article>
  );
}

function safeCitationUrl(value?: string) {
  if (!value) return null;
  if (value.startsWith("/")) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function resultMessage(value: unknown, fallback: string) {
  const message = objectValue(value)?.message;
  return typeof message === "string" ? message : fallback;
}

function objectValue(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

function errorText(error: unknown, fallback: string) {
  if (error instanceof LudexError) {
    if (error.status === 401 || error.status === 403)
      return "Your Ludex session has expired. Sign in again to continue.";
    if (error.code === "allowance-exhausted")
      return "Your assistant allowance is used for now. Your saved conversation is still here.";
    return error.message || fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

function isAuthError(error: unknown) {
  return (
    error instanceof LudexError &&
    (error.status === 401 || error.status === 403)
  );
}
