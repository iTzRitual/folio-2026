"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { CONFIG } from "@/config/constants";
import { contactMessages as copy, contactSheet, heroContent } from "@/data/content";
import { acquireRootScrollLock, type RootScrollLockLease } from "@/lib/rootScrollLock";
import type { RenderControls } from "./Letter";
import styles from "./messages.module.css";

const M = CONFIG.workstation.MESSAGES;
const desktop = () => window.matchMedia(M.DESKTOP_QUERY);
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

type Stage = "message" | "email" | "review";

function useKeyboardViewport(screen: RefObject<HTMLDivElement | null>, enabled: boolean) {
  useLayoutEffect(() => {
    const node = screen.current;
    if (!enabled || !node) return;
    const viewport = window.visualViewport;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const fit = () => {
      if (width !== window.innerWidth) {
        width = window.innerWidth;
        height = window.innerHeight;
      }
      height = Math.max(height, window.innerHeight);
      const visible = viewport?.height ?? window.innerHeight;
      const keyboard = (viewport?.scale ?? 1) === 1 && height - visible > M.MOBILE.KEYBOARD_INSET;
      node.toggleAttribute("data-keyboard", keyboard);
      if (!keyboard) return;
      node.style.setProperty("--visible-height", visible + "px");
      node.style.setProperty("--visible-width", (viewport?.width ?? width) + "px");
      node.style.setProperty("--top", (viewport?.offsetTop ?? 0) + "px");
      node.style.setProperty("--left", (viewport?.offsetLeft ?? 0) + "px");
    };
    fit();
    window.addEventListener("resize", fit);
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    return () => {
      node.removeAttribute("data-keyboard");
      window.removeEventListener("resize", fit);
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
    };
  }, [enabled, screen]);
}

export default function Messages({ screen, reduced, lockRef, controls }: {
  controls: RenderControls;
  screen: RefObject<HTMLDivElement | null>;
  reduced: boolean;
  lockRef?: RefObject<RootScrollLockLease | null>;
}) {
  const wide = useSyncExternalStore(subscribe, () => desktop().matches);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const dismiss = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const emailField = useRef<HTMLInputElement>(null);
  const mail = useRef<HTMLAnchorElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState("down");
  const [received, setReceived] = useState(0);
  const [stage, setStage] = useState<Stage>("message");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const editing = stage === "message";
  const review = stage === "review";
  const raised = open && phase === "raised";
  const inHand = open || phase === "moving" || phase === "raised";
  const visible = raised || (!open && inHand);
  const ready = received === 2;
  const [address, domain] = email.trim().split("@");
  const href = `mailto:${contactSheet.email}?subject=${encodeURIComponent(copy.subject)}&body=${encodeURIComponent(message.trim() + "\r\n\r\nReply to " + email.trim())}`;

  useKeyboardViewport(screen, !wide && raised);

  function close() {
    setOpen(false);
    if (wide) trigger.current?.focus({ preventScroll: true });
    else restoreFocus.current = true;
  }

  useLayoutEffect(() => {
    const panel = screen.current;
    if (!panel) return;
    const sync = () => {
      const current = panel.dataset.phase;
      if (!current) return;
      setPhase(current);
      if (current === "away") setOpen(false);
      if (current === "raised" && reduced) setReceived(2);
    };
    const observer = new MutationObserver(sync);
    observer.observe(panel, { attributeFilter: ["data-phase"] });
    sync();
    return () => observer.disconnect();
  }, [screen, wide, reduced]);

  useEffect(() => {
    if (!raised || ready) return;
    const timer = window.setTimeout(() => setReceived(received + 1), received ? M.PROMPT_DELAY_MS : M.GREETING_MS);
    return () => window.clearTimeout(timer);
  }, [raised, ready, received]);

  useEffect(() => {
    if (!open || !wide) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.isComposing) {
        setOpen(false);
        trigger.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [open, wide]);

  useLayoutEffect(() => {
    const node = dialog.current;
    if (wide || !inHand || !node) return;
    node.showModal();
    trigger.current?.focus({ preventScroll: true });
    const lease = acquireRootScrollLock(window.scrollY, { preventNativeScroll: true });
    if (lockRef) lockRef.current = lease;
    return () => {
      node.close();
      if (lockRef) lockRef.current = null;
      lease.release();
    };
  }, [inHand, wide, lockRef]);

  useLayoutEffect(() => {
    if (inHand || !restoreFocus.current) return;
    restoreFocus.current = false;
    const button = trigger.current;
    if (phase !== "down" || !button) return;
    const focus = () => button.focus({ preventScroll: true });
    const controls = button.closest("[inert]");
    if (!controls) return focus();
    const observer = new MutationObserver(() => {
      observer.disconnect();
      if (document.activeElement === document.body) focus();
    });
    observer.observe(controls, { attributeFilter: ["inert"] });
    return () => observer.disconnect();
  }, [inHand, phase]);

  useLayoutEffect(() => {
    if (!raised) return;
    const focus = wide && window.matchMedia("(pointer:fine)").matches
      ? field.current ?? emailField.current ?? mail.current : dismiss.current;
    focus?.focus({ preventScroll: true });
  }, [raised, wide]);

  useLayoutEffect(() => {
    const area = thread.current;
    if (!area || !raised || editing) return;
    area.scrollTop = area.scrollHeight;
  }, [raised, editing, review]);

  useLayoutEffect(() => {
    if (stage === "email") emailField.current?.focus({ preventScroll: true });
    if (stage === "review") mail.current?.focus({ preventScroll: true });
  }, [stage]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || !raised) return;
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
    {inHand && <StatusBar />}
    <div className={styles.header}>
      <Image src={copy.portrait} width={90} height={90} alt="" unoptimized draggable={false} />
      <strong>{heroContent.title}</strong>
      <button type="button" aria-label="Close messages" ref={dismiss} className={styles.close} onClick={close}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg>
      </button>
    </div>
    <div className={styles.thread} ref={thread} role="log" aria-label="Messages" tabIndex={0}>
      {visible && <div className={styles.history}>
        <div className={styles.today}>Today</div>
        {received > 0 && <p>{copy.greeting}</p>}
        {ready ? <p>{copy.prompt}</p> : <span className={styles.typing} aria-hidden="true"><i /><i /><i /></span>}
        {!editing && <>
          <button type="button" className={styles.reply} aria-label="Edit message" aria-describedby="chat-message" onClick={editMessage}>
            <span id="chat-message">{message.trim()}</span>
          </button>
          <p>{copy.followUp}</p>
        </>}
        {review && <button type="button" className={styles.reply} aria-label="Edit email" aria-describedby="chat-email" onClick={() => setStage("email")}>
          <span id="chat-email">{address}@<wbr />{domain}</span>
        </button>}
      </div>}
    </div>
    {visible && ready && editing && !message && <div className={styles.suggestions}>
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
      <button type="button" aria-label="Edit draft" onClick={editMessage}>
        <span>Edit draft</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
          <path d="m4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4" />
        </svg>
      </button>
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
      <button type="submit" disabled={!ready} aria-label={editing ? "Continue" : "Review draft"}>
        <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2.5" aria-hidden="true"><path d="M11 18V4M4.5 10.5 11 4l6.5 6.5" /></svg>
      </button>
    </form>}
    <div className={styles.indicator} />
  </div>;

  const display = <div id="contact-messages" ref={screen} className={styles.screen}
    data-open={open} data-mobile={!wide} hidden inert={!raised} role={wide ? "dialog" : undefined}
    aria-label={wide ? "Message Natan" : undefined}>{chat}</div>;

  const swap = !wide && inHand;
  const toolbar = controls(
    <button type="button" aria-label={swap && open ? "Back to CV" : "Message Natan"} ref={trigger}
      aria-haspopup="dialog" aria-controls="contact-messages" aria-expanded={open} className={styles.trigger}
      onClick={() => open ? close() : setOpen(true)}>
      {swap && open ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round"
        strokeLinejoin="round" strokeWidth="1.7" aria-hidden="true">
        <path d="M5 2.5h9l5 5v14H5zM14 2.5V8h5M8.5 12h7m-7 4h5"/>
      </svg> : <svg viewBox="0 0 28 28" aria-hidden="true" fill="currentColor">
        <path d="M14 3C7 3 2 7.5 2 13.5c0 3 1.4 5.5 4 7.5l-1 5 6-2.5a15 15 0 0 0 3 .3c7 0 12-4.4 12-10.3S21 3 14 3Z" />
        {[9,14,19].map(x => <circle key={x} cx={x} cy="13.5" r="1.5" fill="#fc502c" />)}
      </svg>}
    </button>
  );

  return <>
    {!swap && toolbar}
    {createPortal(wide ? display :
      <dialog ref={dialog} className={styles.modal} aria-label="Message Natan" data-lenis-prevent=""
        onCancel={event => { event.preventDefault(); close(); }}
        onClick={event => { if (event.target === event.currentTarget) close(); }}>
        {swap && toolbar}
        {display}
      </dialog>, document.body)}
  </>;
}
