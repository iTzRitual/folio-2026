"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { CONFIG } from "@/config/constants";
import { contactMessages as copy, contactSheet, heroContent } from "@/data/content";
import type { RecordPlayer } from "@/lib/recordPlayer";
import { acquireRootScrollLock } from "@/lib/rootScrollLock";
import styles from "./messages.module.css";

const desktop = () => window.matchMedia(CONFIG.workstation.MESSAGES.DESKTOP_QUERY);
function subscribe(callback: () => void) {
  const media = desktop();
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

const clock = () => new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

function StatusBar() {
  const [time, setTime] = useState(clock);
  useEffect(() => {
    const timer = window.setInterval(() => setTime(clock()), 15000);
    return () => window.clearInterval(timer);
  }, []);
  return <div aria-hidden="true" className={styles.status}>
    <span>{time}</span>
    <div />
    <svg viewBox="0 0 59 12" fill="currentColor">
      {[4,6,8,10].map((h,i) => <rect key={h} x={i*4} y={11-h} width="3" height={h} rx=".7" />)}
      <path d="M18 4a11 11 0 0 1 16 0l-1.6 1.6a9 9 0 0 0-12.8 0Zm2.7 2.7a7.5 7.5 0 0 1 10.6 0l-1.6 1.6a5.2 5.2 0 0 0-7.4 0Zm2.7 2.7a3.7 3.7 0 0 1 5.2 0L26 12Z"/>
      <rect x="37.5" y="1" width="18" height="10" rx="3" fill="none" stroke="currentColor" opacity=".6" />
      <rect x="39" y="2.5" width="15" height="7" rx="1.75" />
      <path d="M57 4q3 2 0 4Z" />
    </svg>
  </div>;
}

function Track({ player }: { player: RecordPlayer }) {
  const playing = useSyncExternalStore(player.subscribe, player.isPlaying);
  return <button type="button" className={styles.track} onClick={player.toggle} aria-pressed={playing}
    aria-label={playing ? "Stop the turntable" : "Play Afterglow on the turntable"}>
    <span className={styles.vinyl} />
    <span>Afterglow<small>Vinyl · 0:48</small></span>
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="16" fill="currentColor" />
      <path d={playing ? "M11 11h10v10H11z" : "M12 9.5 23 16l-11 6.5z"} fill="#111" />
    </svg>
  </button>;
}

type Stage = "message" | "email" | "review";

export default function Messages({ screen, player }: { screen: RefObject<HTMLDivElement | null>; player: RecordPlayer }) {
  const wide = useSyncExternalStore(subscribe, () => desktop().matches);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const emailField = useRef<HTMLInputElement>(null);
  const mail = useRef<HTMLAnchorElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<Stage>("message");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const editing = stage === "message";
  const review = stage === "review";
  const href = `mailto:${contactSheet.email}?subject=${encodeURIComponent(copy.subject)}&body=${encodeURIComponent(message.trim() + "\r\n\r\nReply to " + email.trim())}`;

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    const panel = screen.current;
    if (!wide || !open || !panel) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    const focus = () => {
      if (panel.inert || panel.hidden || !window.matchMedia("(pointer:fine)").matches) return;
      if (document.activeElement === trigger.current)
        (field.current ?? emailField.current ?? mail.current)?.focus({ preventScroll: true });
    };
    const observe = new MutationObserver(focus);
    observe.observe(panel, { attributes: true, attributeFilter: ["inert", "hidden"] });
    focus();
    window.addEventListener("keydown", escape);
    return () => {
      observe.disconnect();
      window.removeEventListener("keydown", escape);
    };
  }, [open, wide, screen]);

  useLayoutEffect(() => {
    const node = dialog.current;
    if (wide || !open || !node) return;
    const lease = acquireRootScrollLock(window.scrollY, { preventNativeScroll: true });
    const viewport = window.visualViewport;
    const fit = () => {
      node.style.setProperty("--visible", (viewport?.height ?? window.innerHeight) + "px");
      node.style.setProperty("--top", (viewport?.offsetTop ?? 0) + "px");
    };
    fit();
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    node.showModal();
    return () => {
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
      node.close();
      lease.release();
    };
  }, [open, wide]);

  useLayoutEffect(() => {
    const area = thread.current;
    if (!area || editing || !open) return;
    area.scrollTop = area.scrollHeight;
    if (review) mail.current?.focus({ preventScroll: true });
    else if (wide) emailField.current?.focus({ preventScroll: true });
  }, [editing, review, open, wide]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editing && !message.trim()) return setError("Write a message first.");
    if (!editing && (!email.trim() || !emailField.current?.validity.valid)) return setError("Enter a valid email address.");
    setError("");
    setStage(editing ? "email" : "review");
  }

  function editMessage() {
    setStage("message");
    setError("");
    requestAnimationFrame(() => field.current?.focus({ preventScroll: true }));
  }

  const chat = <div className={styles.chat} data-lenis-prevent="">
    {wide && <StatusBar />}
    <div className={styles.header}>
      <Image src={copy.portrait} width={90} height={90} alt="" unoptimized draggable={false} />
      <strong>{heroContent.title}</strong>
      <button type="button" aria-label="Close messages" className={styles.close} onClick={close}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg>
      </button>
    </div>
    <div className={styles.thread} ref={thread} role="log" aria-label="Messages" tabIndex={0}>
      <div className={styles.history}>
        <div className={styles.today}>Today</div>
        <p>{copy.greeting}</p>
        <Track player={player} />
        <p>{copy.prompt}</p>
        {!editing && <>
          <button type="button" className={styles.reply} aria-label="Edit message" onClick={editMessage}>{message.trim()}</button>
          <p>{copy.followUp}</p>
        </>}
        {review && <button type="button" className={styles.reply} aria-label="Edit email" onClick={() => setStage("email")}>{email.trim()}</button>}
      </div>
    </div>
    {editing && !message && <div className={styles.suggestions}>
      {copy.suggestions.map(({ label, text }) =>
        <button key={label} type="button" onClick={() => {
          setMessage(text);
          setError("");
          field.current?.focus({ preventScroll: true });
        }}>{label}</button>)}
    </div>}
    {review ? <div className={styles.review}>
      <span>Send this draft from your email app.</span>
      <a ref={mail} href={href}>Open Mail <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11" /></svg></a>
      <button type="button" onClick={editMessage}>Edit draft</button>
    </div> : <form onSubmit={submit} className={styles.composer} noValidate aria-label="Message Natan">
      {error && <span id="chat-error" role="alert">{error}</span>}
      <label>
        {editing ? <textarea ref={field} rows={1} required maxLength={1000} value={message} placeholder="Message…"
          aria-label="Your message" aria-invalid={!!error} aria-describedby={error ? "chat-error" : undefined}
          enterKeyHint="next" onChange={event => {
            setMessage(event.target.value);
            if (event.target.value.trim()) setError("");
          }} onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }} /> : <input ref={emailField} type="email" autoComplete="email" required maxLength={160} value={email}
          placeholder="Your email" aria-label="Your email" aria-invalid={!!error} aria-describedby={error ? "chat-error" : undefined}
          enterKeyHint="done" onChange={event => {
            setEmail(event.target.value);
            if (event.target.validity.valid) setError("");
          }} />}
      </label>
      <button type="submit" aria-label={editing ? "Continue" : "Review draft"}>
        <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2.5" aria-hidden="true"><path d="M11 18V4M4.5 10.5 11 4l6.5 6.5" /></svg>
      </button>
    </form>}
    {wide && <div className={styles.indicator} />}
  </div>;

  return <>
    <button type="button" aria-label="Message Natan" ref={trigger} aria-haspopup={wide ? undefined : "dialog"}
      aria-controls="contact-messages" aria-expanded={open} className={styles.trigger} onClick={() => setOpen(!open)}>
      <svg viewBox="0 0 28 28" aria-hidden="true" fill="currentColor">
        <path d="M14 3C7 3 2 7.5 2 13.5c0 3 1.4 5.5 4 7.5l-1 5 6-2.5a15 15 0 0 0 3 .3c7 0 12-4.4 12-10.3S21 3 14 3Z" />
        {[9,14,19].map(x => <circle key={x} cx={x} cy="13.5" r="1.5" fill="#fc502c" />)}
      </svg>
    </button>
    {createPortal(wide ?
      <div id="contact-messages" ref={screen} className={styles.screen} data-open={open} hidden>{chat}</div> :
      <dialog id="contact-messages" ref={dialog} className={styles.dialog} aria-label="Message Natan" onClose={() => setOpen(false)}
        onClick={event => { if (event.target === event.currentTarget) setOpen(false); }}>{chat}</dialog>, document.body)}
  </>;
}
