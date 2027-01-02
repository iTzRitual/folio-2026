import { useContext, useEffect, useRef, useSyncExternalStore } from "react";
import { headerContent, heroContent, projectsData } from "@/data/content";
import { useTheme } from "@/context/ThemeContext";
import { readClock } from "@/lib/portfolioClock";
import { FlightContext, IndexTurnContext } from "./Surface";
import styles from "./post.module.css";

const noSubscription = () => () => {};

function LocalTime() {
  const time = useRef<HTMLTimeElement>(null);
  useEffect(() => {
    const node = time.current!;
    const dialog = node.closest("dialog")!;
    let timer: number | undefined;
    const update = () => { node.textContent = readClock(new Date()); };
    const sync = () => {
      clearInterval(timer);
      if (!dialog.open) return;
      update();
      timer = window.setInterval(update, 1000);
    };
    const watcher = new MutationObserver(sync);
    watcher.observe(dialog, { attributes: true, attributeFilter: ["open"] });
    sync();
    return () => {
      watcher.disconnect();
      clearInterval(timer);
    };
  }, []);
  return <time ref={time} aria-label="Local time in Poland" />;
}

export function BackMark() {
  return <span aria-hidden="true"><svg viewBox="0 0 16 16" width="16" height="16" fill="none">
    <path d="M10.5 2.75 5.25 8l5.25 5.25" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg></span>;
}

interface NavigationProps {
  active: string;
  select: (slug: string) => void;
}

function ProjectIndex({ active, select }: NavigationProps) {
  const turn = useContext(IndexTurnContext);
  const index = useRef<HTMLElement>(null);
  useEffect(() => {
    const node = index.current!;
    const center = () => {
      if (node.scrollWidth <= node.clientWidth) return;
      const current = node.querySelector<HTMLElement>('[aria-current="page"]')!;
      node.scrollLeft = current.offsetLeft - (node.clientWidth - current.offsetWidth) / 2;
    };
    const observer = new ResizeObserver(center);
    observer.observe(node);
    return () => observer.disconnect();
  }, [active]);
  return <nav ref={index} aria-label="Featured Projects" className={styles.projectIndex} data-post-index="">
    {projectsData.map(({ slug, title }) => <button key={slug} type="button" onClick={event => {
      if (turn && event.detail && active !== slug) turn.select(event.currentTarget, () => select(slug));
      else {
        turn?.cancel();
        select(slug);
      }
    }}
      aria-controls="reading-column" aria-current={active === slug ? "page" : undefined} data-project={slug}>
      <span>{title}</span>
    </button>)}
  </nav>;
}

export function Masthead({ back, active, select }: NavigationProps & { back: () => void }) {
  const { theme, setTheme } = useTheme();
  const activeTheme = useSyncExternalStore(noSubscription, () => theme, () => null);
  const { actions } = useContext(FlightContext)!.reader;
  const register = (key: string) => (node: HTMLElement | null) => {
    if (node) actions.set(key, node);
    else actions.delete(key);
  };
  return <>
    <div className={styles.mast} data-post-mast="">
      <LocalTime />
      <div>
        {headerContent.themeOptions.map((option, i) => <span key={option}>
          {!!i && <span aria-hidden="true">{headerContent.themeSeparator}</span>}
          <button ref={register(option)} type="button" aria-pressed={option === activeTheme} onClick={() => setTheme(option)}>{option}</button>
        </span>)}
      </div>
      <a ref={register(headerContent.contact.label)} href={headerContent.contact.href}>{headerContent.contact.label}</a>
    </div>
    <div className={styles.byline}>
      <strong data-post-name="" aria-hidden="true">{heroContent.title}</strong>
      <button className={styles.close} type="button" data-post-signature="" onClick={back} aria-label="Back to Featured Projects">
        <svg className={styles.cross} aria-hidden="true" viewBox="0 0 16 16" fill="none">
          <path d="M2.5 2.5 13.5 13.5M13.5 2.5 2.5 13.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <span className={styles.returnLabel}><BackMark /><span>Projects</span></span>
      </button>
      <ProjectIndex active={active} select={select} />
    </div>
  </>;
}
