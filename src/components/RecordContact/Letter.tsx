import type { FormEvent } from "react";
import { headerContent } from "@/data/content";
import styles from "./contact.module.css";

const mail = headerContent.contact.href;

function draft(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const from = String(data.get("email")).trim();
  const message = String(data.get("message")).trim();
  const body = encodeURIComponent(message + "\r\n\r\n" + from);
  window.location.href = mail + "?subject=Portfolio%20inquiry&body=" + body;
}

function Postage() {
  return <svg aria-hidden="true" className={styles.stamp} viewBox="0 0 124 98" fill="none">
    <g transform="rotate(7 80 46)">
      <path d="M47 6h66v83H47z" fill="#204174" stroke="#204174" strokeWidth="5" strokeDasharray="4 2"/>
      <path d="M50 9h60v77H50z" fill="#fff3d5"/>
      <path d="M53 12h54v56H53z" fill="#ffb169"/>
      <circle cx="87" cy="33" r="13" fill="#fff3d5"/>
      <path d="M53 46l12-13 13 14 7-5 11 8 11-13v31H53z" fill="#d55c37"/>
      <path d="M53 57l10-8 12 4 14-7 18 7v15H53z" fill="#204174"/>
      <path d="M72 55h20l-14 3 19 3-32 6 19-6-12-2 8-2z" fill="#f3d9ac"/>
      <path d="M57 64l6-17 6 17m25 0 4-13 5 13" fill="#204174"/>
      <text x="54" y="81" fontSize="10" fontFamily="monospace" fontWeight="bold" letterSpacing="2" fill="#204174">NM 26</text>
    </g>
    <g stroke="currentColor" strokeWidth="1.6" opacity=".66">
      {[45,51,57,63].map(y => <path key={y} d={`M2 ${y}q11-6 22 0t22 0t22 0`}/>)}
    </g>
  </svg>;
}

export function Letter() {
  return <>
    <Postage />
    <div className={styles.sender}>Natan Mokrzycki</div>
    <h2>Get in <em>touch</em></h2>
    <a className={styles.email} href={mail}>{mail.slice(7)}</a>
    <form onSubmit={draft}>
      <label>Your email
        <input type="email" autoComplete="email" name="email" placeholder="you@domain.com" required maxLength={160} />
      </label>
      <label>Message
        <textarea name="message" rows={3} placeholder="What’s on your mind?" required maxLength={1200} data-lenis-prevent="" />
      </label>
      <button type="submit">Open in Mail
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
          <path d="M3 10 21 3l-6 18-4-8zM11 13 21 3" strokeLinejoin="round"/>
        </svg>
      </button>
    </form>
    <a className={styles.download} href="/cv/natan-mokrzycki-draft.pdf" download aria-label="Download CV">
      Download CV
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <path d="M10 1v12M5 8l5 5 5-5M2 14v4h16v-4"/>
      </svg>
    </a>
  </>;
}
