import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import Image from "next/image";
import { CONFIG } from "@/config/constants";
import { contactSheet, heroContent } from "@/data/content";
import { paperHeight, paperWidth, sheetHeight, sheetWidth } from "./letterPose";
import { CvPager } from "./CvPager";
import action from "@/components/Workstation/action.module.css";
import styles from "./contact.module.css";

const { email, pdf, pages, links } = contactSheet;
const { GRIP_Y, GRIP_INSET, GRIP_PRINT_RADIUS, GRIP_PRINT_FEATHER } = CONFIG.workstation.PAPER;
const gripCenter = `${100 * GRIP_INSET / paperWidth}% ${50 - 100 * GRIP_Y / paperHeight}%`;
const printRadius = sheetWidth * GRIP_PRINT_RADIUS / paperWidth;
const fadeEnd = printRadius + sheetWidth * GRIP_PRINT_FEATHER / paperWidth;
const maskImage = `radial-gradient(circle at ${gripCenter}, transparent ${printRadius}px, black ${fadeEnd}px)`;

export type RenderControls = (trigger?: ReactNode) => ReactNode;

export function Letter({ renderControls, alternatePrint }: {
  renderControls?: (controls: RenderControls) => ReactNode;
  alternatePrint: RefObject<HTMLImageElement | null>;
}) {
  const [index, setIndex] = useState(0);
  const [requested, requestPage] = useState(0);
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

  const controls: RenderControls = trigger => (
    <div className={styles.controls} data-cv-actions="">
      <a className={action.action} href={pdf} download={`${heroContent.title} CV.pdf`}>
        <span className={action.bracket}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M12 2v14m-6-6 6 6 6-6M3 16v5h18v-5" />
          </svg>
          <span>Download CV</span>
        </span>
      </a>
      {trigger}
      <button className={`${action.action} ${styles.copy}`} type="button" onClick={copyEmail} data-copied={copied} aria-label={`Copy email address ${email}`}>
        <span className={action.bracket}>
          <span className={styles.label}>
            <span>{email}</span>
            <span role="status">{copied && "Email copied"}</span>
          </span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M8 8h13v13H8zM15 5V2.5H3V15h2" />
            <path d="m3 12 6 6L21 6" />
          </svg>
        </span>
      </button>
      <div className={styles.profiles}>
        {links.map(({ label, href }) => (
          <a key={label} className={action.action} href={href} target="_blank" rel="noreferrer">
            <span className={action.bracket}>{label}</span>
          </a>
        ))}
      </div>
    </div>
  );

  return <>
    <div className={styles.sheet}>
      <a className={styles.page} data-cv-document="" href={index ? `${pdf}#page=${index + 1}` : pdf} target="_blank" rel="noopener"
        aria-label="Open full CV (PDF, 3 pages)" aria-busy={requested !== index}>
        {pages.map((src, i) => (i === index || i === requested) && (
          <Image key={src} src={src} width={sheetWidth} height={sheetHeight} alt={`${heroContent.title} — CV, page ${i + 1}`}
            ref={i && i === index ? alternatePrint : undefined} hidden={i !== index} data-cv-page={i}
            style={{ maskImage }} draggable={false} unoptimized loading="eager" fetchPriority={i === index ? "low" : "high"}
            onLoad={() => { if (i === requested) setIndex(i); }}
            onError={() => requestPage(index)} />
        ))}
      </a>
      {index === 0 && links.map(({ label, href, left, width }) =>
        <a key={label} href={href} target="_blank" rel="noreferrer" aria-label={label}
          className={styles.profile} style={{ left, width }} />
      )}
      {index === 0 && <button className={styles.printedEmail} type="button" onClick={copyEmail} tabIndex={-1} aria-label="Copy printed email" />}
      <CvPager index={index} requested={requested} count={pages.length} onChange={requestPage} />
    </div>
    {renderControls ? renderControls(controls) : controls()}
  </>;
}
