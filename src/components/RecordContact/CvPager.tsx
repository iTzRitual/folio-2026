import styles from "./pager.module.css";

const arrow = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" aria-hidden="true">
    <path d="M3 12h18m-7-7 7 7-7 7" />
  </svg>
);

export function CvPager({ index, count, onChange }: {
  index: number;
  count: number;
  onChange: (index: number) => void;
}) {
  if (count < 2) return null;
  const first = index === 0;
  const last = index === count - 1;

  function move(step: -1 | 1) {
    const next = index + step;
    if (next >= 0 && next < count) onChange(next);
  }

  return <nav className={styles.pager} aria-label="CV pages" onKeyDown={event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    move(event.key === "ArrowLeft" ? -1 : 1);
  }}>
    <button className={styles.arrow} type="button" aria-label="Previous CV page"
      aria-disabled={first} tabIndex={first ? -1 : 0} onClick={() => move(-1)}>
      {arrow}
    </button>
    <span className={styles.counter} aria-hidden="true">{index + 1} <span>/</span> {count}</span>
    <span className="sr-only" role="status" aria-atomic="true">Page {index + 1} of {count}</span>
    <button className={styles.arrow} type="button" aria-label="Next CV page"
      aria-disabled={last} tabIndex={last ? -1 : 0} onClick={() => move(1)}>
      {arrow}
    </button>
  </nav>;
}
