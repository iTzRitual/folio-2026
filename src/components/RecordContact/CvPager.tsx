import type { MouseEvent } from "react";
import action from "@/components/Workstation/action.module.css";
import styles from "./pager.module.css";

const chevron = (
  <svg aria-hidden="true" width="12" height="14" viewBox="0 0 12 14" stroke="currentColor" strokeWidth="2" fill="none">
    <path d="M8.5 2 3.5 7l5 5" />
  </svg>
);

export function CvPager({ index, requested, count, onChange }: {
  index: number;
  requested: number;
  count: number;
  onChange: (index: number) => void;
}) {
  if (count < 2) return null;
  const first = requested === 0;
  const last = requested === count - 1;

  function select(next: number) {
    if (next >= 0 && next < count && next !== requested) onChange(next);
  }

  function step(event: MouseEvent<HTMLButtonElement>, next: number) {
    if (next === 0 || next === count - 1) {
      event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-page="${next}"]`)?.focus({ preventScroll: true });
    }
    select(next);
  }

  return <nav className={styles.pager} data-cv-pages="" aria-label="CV pages" onKeyDown={event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target;
    const page = target instanceof HTMLButtonElement ? target.dataset.page : undefined;
    const from = page === undefined ? requested : Number(page);
    let next;
    switch (event.key) {
      case "ArrowLeft": next = from - 1; break;
      case "ArrowRight": next = from + 1; break;
      case "Home": next = 0; break;
      case "End": next = count - 1; break;
      default: return;
    }
    event.preventDefault();
    select(next);
    if (page !== undefined || next === 0 || next === count - 1) event.currentTarget.querySelector<HTMLButtonElement>(`[data-page="${next}"]`)?.focus({ preventScroll: true });
  }}>
    <button className={action.action} type="button" aria-label="Previous CV page" aria-keyshortcuts="ArrowLeft"
      disabled={first} onClick={event => step(event, requested - 1)}>
      <span className={action.bracket}>{chevron}</span>
    </button>
    {Array.from({ length: count }, (_, i) =>
      <button key={i} className={action.action} type="button" aria-label={`CV page ${i + 1}`}
        aria-current={i === index ? "page" : undefined} data-page={i} onClick={() => select(i)}>
        <span className={action.bracket}>{i + 1}</span>
      </button>
    )}
    <button className={action.action} type="button" aria-label="Next CV page" aria-keyshortcuts="ArrowRight"
      disabled={last} onClick={event => step(event, requested + 1)}>
      <span className={action.bracket}>{chevron}</span>
    </button>
    <span className="sr-only" role="status" aria-atomic="true">Page {index + 1} of {count}</span>
  </nav>;
}
