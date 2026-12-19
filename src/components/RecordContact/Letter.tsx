import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { heroContent, headerContent } from "@/data/content";
import styles from "./contact.module.css";

const mail = headerContent.contact.href;

function ContactForm() {
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const email = useRef<HTMLInputElement>(null);
  const sending = status === "sending";
  const sent = status === "sent";

  useEffect(() => {
    if (!sending) return;
    const timer = window.setTimeout(() => setStatus("sent"), 950);
    return () => window.clearTimeout(timer);
  }, [sending]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const form = event.currentTarget;
    if (sent) {
      form.reset();
      setStatus("idle");
      requestAnimationFrame(() => email.current?.focus({ preventScroll: true }));
      return;
    }
    const message = form.querySelector("textarea")!;
    if (!message.value.trim()) {
      message.value = "";
      message.reportValidity();
      return;
    }
    setStatus("sending");
  }

  return <form className={styles.form} onSubmit={submit} aria-label="Get in touch">
    <div className={styles.heading}>
      <h3>Get in touch</h3>
      <a className={styles.download} href="/cv/natan-mokrzycki-draft.pdf" download aria-label="Download CV">
        Download CV
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true">
          <path d="M10 1v12M5 8l5 5 5-5M2 14v4h16v-4"/>
        </svg>
      </a>
    </div>
    <div className={styles.fields} hidden={sent}>
      <label className={styles.from}>
        <span>From</span>
        <input ref={email} type="email" autoComplete="email" name="email" aria-label="Your email" placeholder="you@example.com" required readOnly={sending || sent} maxLength={160} />
      </label>
      <textarea name="message" rows={5} aria-label="Your message" placeholder="Write your message…" required readOnly={sending || sent} maxLength={1200} data-lenis-prevent="" />
    </div>
    <div role="status" className={styles.receipt}>
      {sent && <>
        <svg width="60" height="60" viewBox="0 0 60 60" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="30" cy="30" r="28" /><path d="m17 30 9 9 17-18"/>
        </svg>
        <p>Message sent</p>
      </>}
    </div>
    <button className={styles.send} type="submit" data-status={status} aria-disabled={sending} aria-live="polite">
      {sent ? "Write another" : sending ? "Sending…" : "Send message"}
      <span className={styles.arrow} aria-hidden="true">
        <svg width="34" height="34" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.65">
          {sent ? <path d="M5 16h22M16 5v22"/> : <path d="M3 16h25M17 5l11 11-11 11"/>}
        </svg>
      </span>
    </button>
  </form>;
}

export function Letter() {
  const [first, last] = heroContent.title.split(" ");
  return <>
    <div className={styles.identity}>
      <h2>{first}<br />{last}</h2>
      <a className={styles.email} href={mail}>{mail.slice(7)}</a>
      <Image className={styles.portrait} src="/images/cv-portrait.jpg" alt="" width={156} height={156} unoptimized />
      <p className={styles.professions}>{heroContent.professions[0]}<br />{heroContent.professions[1]}</p>
      <p className={styles.tools}>React, TypeScript, Liquid,<br />Three.js, Blender, Figma,<br />Docker, AI Agents</p>
      <div className={styles.links}>
        <a href="https://folio-2026-alpha.vercel.app/" target="_blank" rel="noreferrer">Portfolio</a>
        <a href="https://github.com/iTzRitual" target="_blank" rel="noreferrer">Github</a>
        <a href="https://www.linkedin.com/in/natanmokrzycki/" target="_blank" rel="noreferrer">Linkedin</a>
      </div>
    </div>
    <ContactForm />
  </>;
}
