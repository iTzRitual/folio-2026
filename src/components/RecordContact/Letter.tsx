import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { CONFIG } from "@/config/constants";
import { contactSheet, heroContent } from "@/data/content";
import { sheetHeight, sheetWidth } from "./letterPose";
import styles from "./contact.module.css";

const { email, pdf, page, links } = contactSheet;

export function Letter({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copyEmail() {
    window.clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(email);
    } catch {
      setCopied(false);
      window.prompt("Copy email address", email);
      return;
    }
    setCopied(true);
    timer.current = window.setTimeout(() => setCopied(false), CONFIG.workstation.CONTACT_COPY_MS);
  }

  return <>
    <a className={styles.page} href={pdf} target="_blank" rel="noopener" aria-label="Open full CV (PDF, 3 pages)">
      <Image src={page} width={sheetWidth} height={sheetHeight} alt={`${heroContent.title} — CV, page 1`}
        draggable={false} unoptimized loading="eager" fetchPriority="low" />
    </a>
    {links.map(({ label, href, left, width }) =>
      <a key={label} href={href} target="_blank" rel="noreferrer" aria-label={label}
        className={styles.profile} style={{ left, width }} />
    )}
    <button className={styles.printedEmail} type="button" onClick={copyEmail} tabIndex={-1} aria-label="Copy printed email" />
    <div className={styles.controls}>
      <a className={styles.download} href={pdf} download={`${heroContent.title} CV.pdf`}>
        Download CV
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" aria-hidden="true">
          <path d="M12 2v14m-6-6 6 6 6-6M3 16v5h18v-5" />
        </svg>
      </a>
      {children}
      <button className={styles.copy} type="button" onClick={copyEmail} data-copied={copied} aria-label={`Copy email address ${email}`}>
        <span className={styles.label}>
          <span>{email}</span>
          <span role="status">{copied && "Email copied"}</span>
        </span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" aria-hidden="true">
          <path d="M8 8h13v13H8zM15 5V2.5H3V15h2" />
          <path d="m3 12 6 6L21 6" />
        </svg>
      </button>
    </div>
  </>;
}
