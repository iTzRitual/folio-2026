import type { FormEvent } from "react";
import Image from "next/image";
import { bioImage, experienceData, heroContent, headerContent } from "@/data/content";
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
      <div className={styles.portrait}>
        <Image src={bioImage.src} alt="" width={300} height={400} unoptimized />
      </div>
      <p>{heroContent.professions[0]}<br />{heroContent.professions[1]}</p>
    </div>
    <a className={styles.email} href={mail}>{mail.slice(7)}<span aria-hidden="true">↗</span></a>
    <section className={styles.experience}>
      <h3>Experience</h3>
      {experienceData.slice(0, 2).map(job =>
        <div className={styles.job} key={job.company}>
          <div><strong>{job.company}</strong> {job.position.replace(" (Contractor)", "")}</div>
          <span>{job.duration.replace(" - ", "–")}</span>
        </div>
      )}
    </section>
    <form onSubmit={draft}>
      <h3>Get in touch</h3>
      <input type="email" autoComplete="email" name="email" aria-label="Your email" placeholder="Your email" required maxLength={160} />
      <textarea name="message" rows={2} placeholder="Your message" aria-label="Your message" required maxLength={1200} data-lenis-prevent="" />
      <button type="submit">Open in Mail
        <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M3 17 17 3M5 3h12v12"/>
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
