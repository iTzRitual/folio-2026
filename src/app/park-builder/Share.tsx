import { useEffect, useRef, useState } from "react";
import { decode, type Plan } from "@/lib/skate/blueprint";
import { Icon } from "./Icons";
import styles from "./park.module.css";

export async function copySketch(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    try { return document.execCommand("copy"); } catch { return false; } finally { field.remove(); }
  }
}

export function Transfer({ source, close, load }: { source: string; close: () => void; load: (plan: Plan) => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const dialog = box.current!;
    dialog.showModal();
    input.current?.select();
    return () => dialog.close();
  }, []);
  return <dialog ref={box} onCancel={close} className={styles.dialog} aria-labelledby="share-title">
    <div className={styles.row}>
      <strong id="share-title">{source ? "Skopiuj zaznaczony JSON" : "Wczytaj szkic"}</strong>
      <button onClick={close} aria-label="Zamknij"><Icon name="close" /></button>
    </div>
    <textarea ref={input} aria-label="Konfiguracja JSON" placeholder="Wklej JSON z Park Buildera" defaultValue={source}
      maxLength={150000} readOnly={!!source} spellCheck={false} />
    {message && <p role="alert">{message}</p>}
    <div className={styles.row}>
      <span>{source ? "⌘C lub Ctrl+C" : "Wczytanie można cofnąć."}</span>
      {source ? <button className={styles.cta} onClick={close}>Gotowe</button>
        : <button className={styles.cta} onClick={() => {
          try { load(decode(input.current!.value)); close(); }
          catch (error) { setMessage(error instanceof Error ? error.message : "Nie można odczytać szkicu."); }
        }}>Wczytaj</button>}
    </div>
  </dialog>;
}
