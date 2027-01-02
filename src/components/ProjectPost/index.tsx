"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ProjectPostContext, type ProjectPost } from "@/context/WorkPreviewContext";
import { projectsData } from "@/data/content";
import { readingTarget, type ReadingPage } from "@/lib/readingPosition";
import { HERO_SAFE_WIDTH_CSS } from "@/lib/heroSafeZone";
import { Article } from "./Article";
import { createFlight } from "./flight";
import { navigation, postHref } from "./navigation";
import { FlightContext, IndexTurnContext, Surface } from "./Surface";
import { createIndexTurn, type TurnKind } from "./turn";
import { applyColumnType } from "./typography";
import type { PostVariant, Story } from "./types";
import styles from "./post.module.css";

type Props = { variant: PostVariant; story: Story; base: string; children: ReactNode; tools?: ReactNode; transition?: TurnKind | null };

export function ProjectReader({ variant, story, base, children, tools, transition = "roll" }: Props) {
  const index = projectsData.findIndex(project => project.slug === story.slug);
  const [flight] = useState(() => createFlight(index));
  const turn = useMemo(() => transition && createIndexTurn(transition), [transition]);
  const page = useRef<ReadingPage | null>(null);
  const loaded = useRef(false);
  const [picked, setPicked] = useState(story.slug);
  const dialog = useRef<HTMLDialogElement>(null);
  const route = useRef<ReturnType<typeof navigation> | null>(null);
  const slug = story.slug;
  useLayoutEffect(() => {
    const current = navigation(dialog.current!, flight, slug, variant, base);
    route.current = current;
    if (loaded.current) current.loaded();
    return () => {
      current.dispose();
      route.current = null;
    };
  }, [flight, slug, variant, base]);
  const post = useMemo<ProjectPost>(() => {
    const href = postHref(base, slug, variant);
    const covered = () => flight.live && flight.wash === 1;
    return {
      index, covered, reader: flight.reader,
      prepareEntry: () => route.current?.prepareEntry(page.current ? readingTarget(page.current, "projects", 0, index) : window.scrollY),
      loaded() {
        loaded.current = true;
        route.current?.loaded();
      },
      setLayout: layout => {
        page.current = { layout, width: innerWidth, height: innerHeight };
        if (variant === "D" && dialog.current) applyColumnType(dialog.current, layout);
      },
      play: i => !covered() || (i === flight.reader.project && !flight.paused && flight.inView),
      active: () => flight.live,
      enter: keyboard => route.current?.enter(keyboard),
      href,
      Surface,
    };
  }, [flight, base, variant, slug, index]);
  useLayoutEffect(() => {
    const project = projectsData.findIndex(item => item.slug === picked);
    if (project < 0 || project === flight.reader.project) return;
    flight.select(project);
    if (dialog.current?.open && page.current) {
      route.current?.align(readingTarget(page.current, "projects", 0, project));
    }
  }, [picked, flight]);
  useLayoutEffect(() => {
    const link = document.querySelector<HTMLAnchorElement>('[data-featured-project="' + slug + '"]');
    if (link) link.setAttribute("href", post.href);
  }, [slug, post.href]);
  const back = useCallback(() => route.current?.back(), []);
  return <FlightContext.Provider value={flight}>
    <IndexTurnContext value={turn}>
      <ProjectPostContext.Provider value={post}>{children}</ProjectPostContext.Provider>
      <dialog ref={dialog} data-post="" data-project={picked} data-variant={variant} aria-labelledby="post-heading" data-lenis-prevent="" onClose={() => setPicked(slug)}
        className={styles.page} style={{ "--page-width": HERO_SAFE_WIDTH_CSS } as CSSProperties}>
        <Article variant={variant} story={story} back={back} active={picked} select={setPicked} />
        {picked === slug && tools}
      </dialog>
    </IndexTurnContext>
  </FlightContext.Provider>;
}
