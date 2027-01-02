"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type Lenis from "lenis";
import type { LenisRef } from "lenis/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { previewPacing, projectDirection } from "@/lib/projectGallery";
import { entrySurface, linkPosition, restoredPlace, resumePosition, trackReading } from "@/lib/readingEntry";
import { readingPosition, readingTarget, type ReadingPage } from "@/lib/readingPosition";
import { focusEasing, focusTravel, sectionEasing, sectionTravel } from "@/lib/pageScrollMotion";
import { DETAILS_SECTION_KEYS } from "@/data/detailsContent";
import type { ReadingDestination } from "@/context/SceneJourneyContext";
import { calculateDetailsLayout, calculateDetailsOverflowViewports } from "@/lib/detailsLayout";
import { scrollTimeline } from "@/lib/scrollLoop";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useProjectPost } from "@/context/WorkPreviewContext";
import {
  acquireRootScrollLock,
  rootScrollLock,
  subscribeRootScrollLock,
  type RootScrollLockLease,
} from "@/lib/rootScrollLock";
import type { BioVariant } from "@/data/content";

gsap.registerPlugin(ScrollTrigger);

const RESIZE_DEBOUNCE_MS = 150;

interface PageScrollRuntimeOptions {
  enabled?: boolean;
  loopEnabled?: boolean;
  onLoopFrame?: (lenis: Lenis, from: number, target: number, loopStart: number) => void;
  bioVariant: BioVariant;
  fontsReady: boolean;
  removeLoader: boolean;
  prefersReducedMotion: boolean;
}

export function usePageScrollRuntime({
  enabled = true,
  loopEnabled = false,
  onLoopFrame,
  bioVariant,
  fontsReady,
  removeLoader,
  prefersReducedMotion,
}: PageScrollRuntimeOptions) {
  const study = useFolioStudy();
  const setPostLayout = useProjectPost()?.setLayout;
  const projectStops = study?.projectStops;
  const projectCaptions = projectStops === "all";
  const device = study?.device;
  const projectIndex = study?.projectIndex;
  const studioEntry = study?.studioEntry;
  const page = useRef<ReadingPage | null>(null);
  const position = useRef(0);
  const resume = useRef<{ url: string; y: number } | null>(null);
  const enteringStudio = useRef(false);
  const loaded = useRef(false);
  const reading = useRef<{ page: ReadingPage; y: number } | null>(null);
  const restore = useRef<number | undefined>(undefined);
  const contactHold = study?.loopShader?.contactHold;
  const preface = study?.composition?.preface?.measure;
  const portrait = prefersReducedMotion ? undefined : study?.portrait;
  const previousPortrait = useRef(portrait);
  const lenisRef = useRef<LenisRef>(null);
  const loaderScrollLeaseRef = useRef<RootScrollLockLease | null>(null);
  const [overflowViewports, setOverflowViewports] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const update = () => {
      const input = {
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        editedPacing: previewPacing(window.location.search),
        cvProjects: projectDirection(window.location.search) === "cv",
        projectStops,
        projectCaptions,
        device,
        preface,
        portrait,
        bioVariant,
        fontsReady,
      };
      const layout = calculateDetailsLayout(input);
      setPostLayout?.(layout);
      const next = layout.overflow / input.viewportHeight;
      if (fontsReady) {
        const previous = page.current;
        const current = { width: input.viewportWidth, height: input.viewportHeight, layout };
        if (!loaded.current && location.pathname === "/") {
          const place = restoredPlace();
          if (place) {
            const y = resumePosition(place, current, (width, height) => ({
              width, height, layout: calculateDetailsLayout({ ...input, viewportWidth: width, viewportHeight: height }),
            }));
            resume.current = { url: place.url, y };
          }
        }
        const resized = previous && (previous.width !== current.width || previous.height !== current.height || previous.layout.overflow !== layout.overflow);
        if (device && resized && (previous.layout.projectStage.compact || layout.projectStage.compact ||
          previous.layout.projectStage.rail?.flow || layout.projectStage.rail?.flow) && !rootScrollLock.active) {
          const active = projectIndex?.read();
          const source = reading.current ?? { page: previous, y: position.current };
          const y = readingPosition(source.page, current, source.y, active);
          const { height, layout: origin } = source.page;
          const distance = source.y - scrollTimeline(height, origin.overflow / height, false).transition;
          const onList = distance >= origin.sections.education.headingY && distance < origin.sections.courses.bottomY;
          reading.current = onList ? source : null;
          if (y !== undefined) {
            position.current = restore.current = Math.round(y);
            const lenis = lenisRef.current?.lenis;
            if (lenis) {
              lenis.resize();
              lenis.scrollTo(position.current, { immediate: true });
            } else window.scrollTo({ top: position.current, behavior: "instant" });
          }
        }
        page.current = current;
      }
      if (previousPortrait.current !== portrait && !rootScrollLock.active) {
        const previous = calculateDetailsOverflowViewports({ ...input, portrait: previousPortrait.current });
        const height = input.viewportHeight;
        const before = scrollTimeline(height, previous, false).revealStart;
        const after = scrollTimeline(height, next, false).revealStart;
        const start = Math.min(before, after) - height / 2;
        if (previous !== next && window.scrollY > start) {
          const progress = Math.min(1, (window.scrollY - start) / (before - start));
          const top = Math.round(window.scrollY + progress * (after - before));
          const lenis = lenisRef.current?.lenis;
          if (lenis) lenis.scrollTo(top, { immediate: true });
          else window.scrollTo({ top, behavior: "instant" });
        }
      }
      previousPortrait.current = portrait;
      setOverflowViewports(next);
    };

    update();

    let debounce: number | undefined;
    const remember = () => {
      if (page.current?.width !== innerWidth || page.current.height !== innerHeight) return;
      if (Math.abs(position.current - window.scrollY) >= 1) reading.current = null;
      position.current = window.scrollY;
    };
    const onResize = () => {
      if (device) return update();
      window.clearTimeout(debounce);
      debounce = window.setTimeout(update, RESIZE_DEBOUNCE_MS);
    };

    if (device) window.addEventListener("scroll", remember, { passive: true });
    window.addEventListener("resize", onResize, true);
    return () => {
      window.clearTimeout(debounce);
      window.removeEventListener("scroll", remember);
      window.removeEventListener("resize", onResize, true);
    };
  }, [enabled, bioVariant, fontsReady, portrait, preface, projectStops, projectCaptions, device, projectIndex, setPostLayout]);

  useLayoutEffect(() => {
    const y = restore.current;
    restore.current = undefined;
    if (y === undefined || rootScrollLock.active || Math.abs(window.scrollY - y) < 1) return;
    const lenis = lenisRef.current?.lenis;
    if (lenis) {
      lenis.resize();
      lenis.scrollTo(y, { immediate: true });
    } else window.scrollTo({ top: y, behavior: "instant" });
  }, [overflowViewports, device]);

  useEffect(() => {
    lenisRef.current?.lenis?.resize();
    ScrollTrigger.refresh();
  }, [overflowViewports]);

  const moveTo = useCallback((y: number, mode: "section" | "focus", heading?: ReadingDestination) => {
    const current = page.current;
    if (!enabled || !removeLoader || !current || rootScrollLock.active) return;
    const lenis = lenisRef.current?.lenis;
    const focus = () => {
      if (!heading || heading === "hero") return;
      requestAnimationFrame(() => {
        if (rootScrollLock.active || Math.abs(window.scrollY - y) > 2) return;
        document.querySelector<HTMLElement>('h2[data-reading-section="' + heading + '"]')?.focus({ preventScroll: true });
      });
    };
    if (!lenis?.limit) {
      window.scrollTo({ top: y, behavior: "instant" });
      focus();
      return;
    }
    const distance = y - lenis.scroll;
    lenis.scrollTo(lenis.animatedScroll + distance, {
      programmatic: false,
      userData: heading === "hero" ? { returningToHero: true } : undefined,
      immediate: prefersReducedMotion || Math.abs(distance) < 1,
      duration: mode === "section" ? sectionTravel(distance, current.height) : focusTravel(distance, current.height),
      easing: mode === "section" ? sectionEasing : focusEasing,
      onComplete: focus,
    });
  }, [enabled, removeLoader, prefersReducedMotion]);

  const openSection = useCallback((section: ReadingDestination, keyboard: boolean) => {
    if (section === "hero") moveTo(0, "section", "hero");
    else if (page.current) moveTo(readingTarget(page.current, section), "section", keyboard ? section : undefined);
  }, [moveTo]);

  useEffect(() => {
    if (!enabled || !removeLoader) return;
    const reveal = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || (!target.matches(":focus-visible") && !target.matches("h2"))) return;
      const anchor = target.closest<HTMLElement>("[data-reading-section]");
      if (!anchor) return;
      const { readingSection, readingOffset, projectIndex } = anchor.dataset;
      const section = DETAILS_SECTION_KEYS.find(key => key === readingSection);
      if (!page.current || (!section && readingSection !== "hero")) return;
      const index = projectIndex === undefined ? undefined : Number(projectIndex);
      moveTo(section ? readingTarget(page.current, section, Number(readingOffset ?? 0), index) : 0, "focus");
    };
    document.addEventListener("focusin", reveal);
    return () => document.removeEventListener("focusin", reveal);
  }, [enabled, removeLoader, moveTo]);

  useEffect(() => {
    if (!enabled || !loopEnabled || !removeLoader || prefersReducedMotion) return;
    const onKey = (event: KeyboardEvent) => {
      const lenis = lenisRef.current?.lenis;
      if (!lenis || rootScrollLock.active || event.defaultPrevented ||
        event.metaKey || event.ctrlKey || event.altKey ||
        (event.target instanceof HTMLElement && event.target.closest("a, button, input, textarea, select, [contenteditable], [data-lenis-prevent]"))) return;
      const height = window.innerHeight;
      if (event.key === "End" || event.key === "Home") {
        event.preventDefault();
        const { contact } = scrollTimeline(height, overflowViewports, true);
        lenis.scrollTo(event.key === "End" ? contact : 0, { immediate: true });
        return;
      }
      const step = event.key === "ArrowDown" ? 40 : event.key === "ArrowUp" ? -40
        : event.key === "PageDown" || (event.key === " " && !event.shiftKey) ? height
        : event.key === "PageUp" || event.key === " " ? -height : 0;
      if (!step || (lenis.scroll + step > 0 && lenis.scroll + step < lenis.limit)) return;
      event.preventDefault();
      lenis.scrollTo(lenis.scroll + step, { immediate: true });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled, loopEnabled, removeLoader, prefersReducedMotion, overflowViewports]);

  useEffect(() => {
    const syncNativeScrollLock = () => {
      const overflow = rootScrollLock.preventNativeScroll ? "hidden" : "";
      document.documentElement.style.overflow = overflow;
      document.body.style.overflow = overflow;
    };
    const unsubscribe = subscribeRootScrollLock(syncNativeScrollLock);
    syncNativeScrollLock();
    return () => {
      unsubscribe();
      document.documentElement.style.overflow = "";
      document.body.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    if (!enabled || !removeLoader || prefersReducedMotion) return;

    let wasLocked = false;
    let activeInstance: { start: () => void } | null = null;
    const getInstance = () => {
      const instance = lenisRef.current?.lenis;
      if (instance) activeInstance = instance;
      return instance;
    };
    const syncLock = () => {
      const instance = getInstance();
      if (!instance) return;

      if (rootScrollLock.active) {
        if (!wasLocked) instance.stop();
        wasLocked = true;
        window.scrollTo(0, rootScrollLock.y);
        return;
      }

      if (wasLocked) instance.start();
      wasLocked = false;
    };
    const unsubscribe = subscribeRootScrollLock(syncLock);
    syncLock();
    let width = 0;
    let height = 0;
    let loopStart = 0;
    const update = (time: number) => {
      const instance = getInstance();
      if (!instance) return;

      if (rootScrollLock.active) {
        if (!wasLocked) instance.stop();
        wasLocked = true;
        window.scrollTo(0, rootScrollLock.y);
        return;
      }

      if (wasLocked) {
        instance.start();
        wasLocked = false;
      }
      const from = instance.animatedScroll;
      const target = instance.targetScroll;
      instance.raf(time * 1000);
      if (loopEnabled && onLoopFrame) {
        if (height !== window.innerHeight || width !== window.innerWidth) {
          width = window.innerWidth;
          height = window.innerHeight;
          loopStart = scrollTimeline(height, overflowViewports, true, contactHold?.(width, height)).loopStart;
        }
        onLoopFrame(instance, from, target, loopStart);
      }
    };
    gsap.ticker.add(update);
    gsap.ticker.lagSmoothing(0);

    return () => {
      unsubscribe();
      if (wasLocked) activeInstance?.start();
      gsap.ticker.remove(update);
    };
  }, [enabled, removeLoader, prefersReducedMotion, loopEnabled, onLoopFrame, overflowViewports, contactHold]);

  const positionLoader = useCallback((top: number) => {
    loaderScrollLeaseRef.current?.update(top);
    if (Math.abs(window.scrollY - top) >= 1) window.scrollTo({ top, behavior: "instant" });
  }, []);

  const openingPosition = useCallback((current: ReadingPage) => (
    resume.current?.url === location.href ? resume.current.y
      : linkPosition(current, location.hash, history.state?.returnToProject)
  ), []);

  const preparePage = useCallback(() => {
    enteringStudio.current = false;
    const current = page.current;
    if (!current || !loaderScrollLeaseRef.current || location.pathname !== "/") return;
    const top = openingPosition(current);
    if (!top) return;
    const surface = entrySurface(current, top);
    if (surface === "studio" && studioEntry && !prefersReducedMotion) {
      enteringStudio.current = true;
      return;
    }
    positionLoader(top);
    return surface === "studio" ? "scene" : surface;
  }, [studioEntry, prefersReducedMotion, positionLoader, openingPosition]);

  const finishOpening = useCallback((done: () => void) => {
    if (!enteringStudio.current) {
      studioEntry?.arrive();
      return done();
    }
    const arrive = () => {
      if (page.current && location.pathname === "/") positionLoader(openingPosition(page.current) ?? 0);
      done();
    };
    if (studioEntry && !prefersReducedMotion) studioEntry.play(arrive);
    else arrive();
  }, [studioEntry, positionLoader, prefersReducedMotion, openingPosition]);

  useEffect(() => {
    if (!enabled || !removeLoader) return;
    loaded.current = true;
    const stopTracking = trackReading(() => {
      const current = page.current;
      if (!current || location.pathname !== "/") return;
      const y = window.scrollY;
      return { width: current.width, height: current.height, y, active: projectIndex?.read(), studio: entrySurface(current, y) === "studio" };
    });
    const jump = () => {
      if (location.pathname !== "/" || !page.current) return;
      const top = linkPosition(page.current, location.hash);
      if (top !== undefined) moveTo(top, "section");
    };
    window.addEventListener("hashchange", jump);
    return () => {
      stopTracking();
      window.removeEventListener("hashchange", jump);
    };
  }, [enabled, removeLoader, projectIndex, moveTo]);

  useLayoutEffect(() => {
    const original = history.scrollRestoration;
    history.scrollRestoration = "manual";
    return () => { history.scrollRestoration = original; };
  }, []);

  useEffect(() => {
    if (enabled && !removeLoader) {
      loaderScrollLeaseRef.current = acquireRootScrollLock(0, {
        preventNativeScroll: true,
      });
      window.scrollTo(0, 0);
    }

    return () => {
      loaderScrollLeaseRef.current?.release();
      loaderScrollLeaseRef.current = null;
    };
  }, [enabled, removeLoader]);

  return { lenisRef, overflowViewports, openSection, preparePage, finishOpening };
}
