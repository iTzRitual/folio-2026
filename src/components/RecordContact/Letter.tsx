import type { FormEvent } from "react";
import Image from "next/image";
import { heroContent, headerContent } from "@/data/content";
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
    <form onSubmit={draft}>
      <h3>Get in touch</h3>
      <label>
        <input type="email" autoComplete="email" name="email" placeholder=" " required maxLength={160} />
        <span>Your email</span>
      </label>
      <label>
        <textarea name="message" rows={5} placeholder=" " required maxLength={1200} data-lenis-prevent="" />
        <span>Your message</span>
      </label>
      <button type="submit">Open in Mail
        <svg width="21" height="21" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true">
          <path d="M3 17 17 3M5 3h12v12"/>
        </svg>
      </button>
    </form>
    <a className={styles.download} href="/cv/natan-mokrzycki-draft.pdf" download aria-label="Download CV">
      Download CV
      <svg width="21" height="21" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true">
        <path d="M10 1v12M5 8l5 5 5-5M2 14v4h16v-4"/>
      </svg>
    </a>
  </>;
}
