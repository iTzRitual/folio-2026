"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { usePathname } from "next/navigation";
import { ProjectPostContext, type ProjectPost } from "@/context/WorkPreviewContext";
import { projectsData } from "@/data/content";
import { HERO_SAFE_WIDTH_CSS } from "@/lib/heroSafeZone";
import { Article } from "./Article";
import { createFlight } from "./flight";
import { navigation, postHref } from "./navigation";
import { FlightContext, Surface } from "./Surface";
import { applyColumnType } from "./typography";
import type { PostVariant, Story } from "./types";
import styles from "./post.module.css";

type Props = { variant: PostVariant; stories: readonly Story[]; base: string; children: ReactNode };

export function ProjectReader({ variant, stories, base, children }: Props) {
  const pathname = usePathname();
  const [flight] = useState(createFlight);
  const initialSlug = stories.find(item => pathname.replace(/\/$/, "") === base + "/" + item.slug)?.slug ?? stories[0].slug;
  const [activeSlug, setActiveSlug] = useState(initialSlug);
  const [picked, setPicked] = useState(initialSlug);
  const activeSlugRef = useRef(activeSlug);
  const dialog = useRef<HTMLDialogElement>(null);
  const route = useRef<ReturnType<typeof navigation> | null>(null);
  const slugs = useMemo(() => stories.map(item => item.slug), [stories]);
  const story = stories.find(item => item.slug === activeSlug) ?? stories[0];
  const activate = useCallback((slug: string) => {
    if (activeSlugRef.current === slug) return;
    activeSlugRef.current = slug;
    flushSync(() => {
      setActiveSlug(slug);
      setPicked(slug);
    });
  }, []);
  useLayoutEffect(() => {
    activeSlugRef.current = activeSlug;
  }, [activeSlug]);
  useLayoutEffect(() => {
    const current = navigation(dialog.current!, flight, slugs, variant, base, activate);
    route.current = current;
    return () => {
      current.dispose();
      route.current = null;
    };
  }, [flight, slugs, variant, base, activate]);
  const post = useMemo<ProjectPost>(() => {
    const href = postHref(base, activeSlug, variant);
    const index = projectsData.findIndex(project => project.slug === activeSlug);
    const indexToSlug = new Map(
      stories.map(item => [projectsData.findIndex(project => project.slug === item.slug), item.slug] as const)
        .filter(([i]) => i >= 0),
    );
    const covered = () => flight.live && flight.wash === 1;
    return {
      index, covered, reader: flight.reader,
      setLayout: variant === "D" ? layout => {
        if (dialog.current) applyColumnType(dialog.current, layout);
      } : undefined,
      play: i => !covered() || (i === index && !flight.paused && flight.inView),
      active: () => flight.live,
      enter: (i, keyboard) => {
        const slug = indexToSlug.get(i);
        if (slug) route.current?.enter(slug, keyboard);
      },
      href,
      hrefFor: i => {
        const slug = indexToSlug.get(i);
        return slug ? postHref(base, slug, variant) : undefined;
      },
      Surface,
    };
  }, [flight, base, variant, activeSlug, stories]);
  useLayoutEffect(() => {
    for (const item of stories) {
      const link = document.querySelector<HTMLAnchorElement>('[data-featured-project="' + item.slug + '"]');
      if (link) link.setAttribute("href", postHref(base, item.slug, variant));
    }
  }, [stories, base, variant]);
  const back = useCallback(() => route.current?.back(), []);
  return <FlightContext.Provider value={flight}>
    <ProjectPostContext.Provider value={post}>{children}</ProjectPostContext.Provider>
    <dialog ref={dialog} data-post="" data-variant={variant} aria-labelledby="post-heading" data-lenis-prevent="" onClose={() => setPicked(activeSlugRef.current)}
      className={styles.page} style={{ "--page-width": HERO_SAFE_WIDTH_CSS } as CSSProperties}>
      <Article variant={variant} stories={stories} story={story} back={back} active={picked} select={setPicked} />
    </dialog>
  </FlightContext.Provider>;
}
