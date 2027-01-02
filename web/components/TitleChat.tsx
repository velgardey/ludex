"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, ArrowUpRight, Trash } from "@phosphor-icons/react";
import { LudexError, type CatalogHit, type LudexClient } from "@ludex/client";
import type { AssistantState } from "../../packages/client/src/assistant";
import { Modal } from "./Primitives";
import { LunaMark } from "./Companion";
import chat from "./Companion.module.css";
import styles from "./TitleChat.module.css";

type Turn = {role: "user" | "assistant"; text: string};
type Props = {client: LudexClient; title: CatalogHit | null; onClose: () => void};

// The parent keys this component by account. No chat text goes into browser storage.
export function TitleChat({client, title, onClose}: Props) {
  const [threads, setThreads] = useState<Record<string, Turn[]>>({});
  if (!title) return null;
  return <Modal open onClose={onClose} title={title.title}
    description={`Luna · AI chat${title.year ? " · " + title.year : ""}`} wide>
    <Conversation key={title.id} title={title} client={client} threads={threads}
      update={(key, turns) => setThreads(previous => ({...previous, [key]: turns}))} />
  </Modal>;
}

function Conversation({client, title, threads, update}: {
  client: LudexClient; title: CatalogHit; threads: Record<string, Turn[]>;
  update: (key: string, turns: Turn[]) => void;
}) {
  const [spoilers, setSpoilers] = useState(false);
  const [drafts, setDrafts] = useState({ safe: "", ending: "" });
  const mode = spoilers ? "ending" : "safe";
  const draft = drafts[mode];
  const setDraft = (text: string) => setDrafts(previous => ({ ...previous, [mode]: text }));
  const [status, setStatus] = useState<AssistantState>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const [enabling, setEnabling] = useState(false);
  const [reload, setReload] = useState(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const key = JSON.stringify([title.id, spoilers]);
  const history = threads[key] ?? [];
  const busy = !!pending || enabling;
  const ready = status?.status === "ready" && status.cloudConsent;
  const game = title.media === "game";
  const starters = spoilers ? [
    "I just finished it and I need to talk about that ending.",
    "What’s your read on the last scene?",
    "I have a theory. Can I run it by you?",
  ] : [
    game ? "I just got through the hardest part!" : "I can’t stop thinking about one scene.",
    game ? "Give me a hint without solving it for me." : "Can we talk about a character’s motives?",
    "I’m partway through. Ask me where I am first.",
  ];
  useEffect(() => {
    let active = true;
    client.request<AssistantState>("/assistant/state").then(
      result => { if (active) setStatus(result); },
      () => { if (active) setError("Couldn’t check your chat settings."); },
    );
    return () => {active = false;};
  }, [client, reload]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = history.length || pending ? log.current.scrollHeight : 0;
  }, [history.length, pending, spoilers]);

  async function enable() {
    if (!status || busy) return;
    setEnabling(true);
    setError("");
    try {
      const settings = await client.request<{notificationPreferences?: Record<string,boolean>}>("/account/settings");
      await client.request("/account/settings", {notificationPreferences: {...settings.notificationPreferences, aiCloudConsent:true}});
      setStatus({...status, cloudConsent:true});
    } catch { setError("Couldn’t turn on cloud replies. Please try again."); }
    finally { setEnabling(false); }
  }

  async function send() {
    const text = draft.trim();
    if (!ready || !text || busy) return;
    setError("");
    setPending(text);
    setDraft("");
    try {
      const reply = await client.request<{text:string}>("/assistant/title-chat", {
        titleId:title.id, requestId:crypto.randomUUID(), history:history.slice(-12), text, spoilers,
      });
      if (!reply?.text?.trim()) throw new Error();
      update(key, [...history, {role:"user",text}, {role:"assistant",text:reply.text}]);
    } catch (e) {
      setDraft(text);
      const code = e instanceof LudexError ? e.code : "";
      if (code === "cloud-consent-required") setStatus({...status, cloudConsent:false});
      setError(code === "assistant-context-too-long" ? "Please shorten your message and try again."
        : code === "rate-limited" || code === "assistant-busy" ? "Give it a moment before sending again."
        : "Luna couldn’t reply. Your message is here to retry.");
    } finally { setPending(""); }
  }
  return <section className={styles.room} aria-label="Title chat">
    <div className={styles.bar}>
      <div className="segmented" role="group" aria-label="Spoiler preference">
        {[false,true].map(value => <button key={String(value)} disabled={busy}
          className={value === spoilers ? "selected" : ""} aria-pressed={value === spoilers}
          onClick={() => {if (value !== spoilers) {setSpoilers(value);if(status)setError("");}}}>
          {value ? "Discuss the ending" : "No spoilers"}
        </button>)}
      </div>
      {!!history.length && <button className="icon-button" disabled={busy} aria-label="Clear this chat"
        onClick={() => {if (window.confirm("Clear this conversation?")) update(key,[]);}}><Trash size={19}/></button>}
    </div>
    {!status && !error && <p role="status">Checking chat settings…</p>}
    {status && status.status !== "ready" && <p role="status">
      Cloud replies are unavailable right now.
    </p>}
    {status?.status === "ready" && !status.cloudConsent && <div className={styles.consent}>
      <LunaMark />
      <p>Turn on cloud replies for your account to talk with Luna. Azure receives the title, your message and recent turns in this chat. This also lets the journal companion use relevant library entries and notes. You can turn it off in Settings under Manage cloud context.</p>
      <button className="button" disabled={busy} onClick={enable}>Enable cloud replies</button>
    </div>}
    {(ready || !!history.length) && <div role="log" aria-label="Conversation" className={styles.log} ref={log} tabIndex={0}>
      {!history.length && !pending && ready && <div className={chat.empty}>
        <LunaMark />
        <h3>{spoilers ? "How did that ending land for you?" : "What’s on your mind?"}</h3>
        <p>{spoilers ? "Spoilers are on for this conversation." : "Tell Luna where you are so you can talk without jumping ahead."}</p>
        <div className={chat.prompts}>
          {starters.map(prompt => <button className={chat.prompt} key={prompt} onClick={() => {
          setDraft(draft ? (draft + " " + prompt).slice(0, 1500) : prompt);input.current?.focus();
        }}>{prompt} <ArrowUpRight size={15} aria-hidden="true"/></button>)}
        </div>
      </div>}
      {history.map((turn,i) => <div key={i} className={styles[turn.role]}>
        <small>{turn.role === "user" ? "You" : "Luna"}</small><p>{turn.text}</p>
      </div>)}
      {pending && <><div className={styles.user}><small>You</small><p>{pending}</p></div><p role="status">Luna is typing…</p></>}
    </div>}
    {error && <p role="alert">{error} {!status && <button onClick={() => {setError("");setReload(n=>n+1);}}>Retry</button>}</p>}
    {ready && <form className={chat.composer} onSubmit={e => {e.preventDefault();void send();}}>
      <textarea className={chat.input} rows={draft.length > 38 ? 2 : 1} aria-label="Message Luna" placeholder="Tell me what stuck with you…" ref={input}
        maxLength={1500} disabled={busy} value={draft} onChange={e=>setDraft(e.target.value)}
        onKeyDown={e => {if (e.key==="Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer:fine)").matches) {
          e.preventDefault();void send();
        }}}/>
      <button className={chat.send} aria-label="Send message" disabled={busy || !draft.trim()}><ArrowUp size={21} weight="bold"/></button>
    </form>}
    <small>Separate chats for each spoiler setting. Refreshing or signing out clears them.</small>
  </section>;
}
