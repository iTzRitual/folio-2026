import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { contactSheet, heroContent, headerContent } from "@/data/content";
import styles from "./contact.module.css";

const mail = headerContent.contact.href;

function Experience() {
  const { role, employer, since, stack, description } = contactSheet.experience;
  return <section>
    <h3>Experience</h3>
    <div className={styles.role}>
      <h4>{role}</h4>
      <p><time dateTime={since}>{since}</time> – present</p>
    </div>
    <p>{employer}</p>
    <div className={styles.project}>
      <ul className={styles.stack} aria-label="Technologies">
        {stack.map(name => <li key={name}>{name}</li>)}
      </ul>
      <p>{description}</p>
    </div>
  </section>;
}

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
    <h3>Get in touch</h3>
    <div className={styles.fields} hidden={sent}>
      <label className={styles.from}>
        <span>From</span>
        <input ref={email} type="email" autoComplete="email" name="email" aria-label="Your email" placeholder="you@example.com" required readOnly={sending || sent} maxLength={160} />
      </label>
      <textarea name="message" rows={4} aria-label="Your message" placeholder="Write your message…" required readOnly={sending || sent} maxLength={1200} data-lenis-prevent="" />
    </div>
    <div role="status" className={styles.receipt}>
      {sent && <>
        <svg width="48" height="48" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
          <path d="m6 24 12 12 24-25" />
        </svg>
        <p>Message sent</p>
      </>}
    </div>
    <div className={styles.controls}>
      <a className={styles.download} href="/cv/natan-mokrzycki-draft.pdf" download aria-label="Download CV">
        Download CV
        <svg width="26" height="26" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true">
          <path d="M10 1v12M5 8l5 5 5-5M2 14v4h16v-4"/>
        </svg>
      </a>
      <button className={styles.send} type="submit" data-status={status} aria-disabled={sending} aria-live="polite">
        {sent ? "Write another" : sending ? "Sending…" : "Send message"}
        <svg width="34" height="34" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true">
          {sent ? <path d="M5 16h22M16 5v22"/> : <path d="M3 16h25M17 5l11 11-11 11"/>}
        </svg>
      </button>
    </div>
  </form>;
}

export function Letter() {
  const [first, last] = heroContent.title.split(" ");
  return <>
    <div className={styles.identity}>
      <h2>{first}<br />{last}</h2>
      <address className={styles.address}>
        <a href={mail}>{mail.slice(7)}</a>
        {contactSheet.location}
      </address>
      <Image className={styles.portrait} src="/images/cv-portrait.jpg" alt="" width={144} height={144} unoptimized />
      <p className={styles.professions}>{heroContent.professions[0]}<br />{heroContent.professions[1]}</p>
      <p className={styles.tools}>{contactSheet.tools.join("\n")}</p>
      <div className={styles.links}>
        <a href="https://folio-2026-alpha.vercel.app/" target="_blank" rel="noreferrer">Portfolio</a>
        <a href="https://github.com/iTzRitual" target="_blank" rel="noreferrer">GitHub</a>
        <a href="https://www.linkedin.com/in/natanmokrzycki/" target="_blank" rel="noreferrer">LinkedIn</a>
      </div>
    </div>
    <Experience />
    <ContactForm />
  </>;
}
