import { useEffect, useRef, useState } from "react";
import { headerContent } from "@/data/content";

export const email = headerContent.contact.href.slice(7);
export const cv = "/cv/natan-mokrzycki-draft.pdf";
export const github = "https://github.com/iTzRitual";

const paths = {
  arrow: "M5 19 19 5M6 5h13v13",
  down: "M12 2v14m-6-6 6 6 6-6M3 16v5h18v-5",
  copy: "M8 8h12v13H8zM15 5V2H3v14h2",
  done: "M3 12l6 6L21 5",
  up: "M12 21V3M4 11l8-8 8 8",
};

export function Icon({ icon }: { icon: keyof typeof paths }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="ending-icon" aria-hidden="true"><path d={paths[icon]} /></svg>;
}

export function CopyMail() {
  const [message, setMessage] = useState("");
  const timeout = useRef(0);
  useEffect(() => () => clearTimeout(timeout.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(email);
      setMessage("Copied");
    } catch {
      window.prompt("Copy email address", email);
    }
    clearTimeout(timeout.current);
    timeout.current = window.setTimeout(() => setMessage(""), 1700);
  }
  return <button type="button" className="ending-copy" onClick={copy} aria-label="Copy email address" title="Copy email address">
    <Icon icon={message ? "done" : "copy"} /><span role="status">{message}</span>
  </button>;
}

export function Back({ back }: { back: () => void }) {
  return <button type="button" className="ending-back" onClick={back}><Icon icon="up"/> Back to desk</button>;
}
