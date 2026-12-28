"use client";

import { useEffect, useRef, useState } from "react";
import type Lenis from "lenis";
import type { LenisRef } from "lenis/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { previewPacing, projectDirection } from "@/lib/projectGallery";
import { calculateDetailsOverflowViewports } from "@/lib/detailsLayout";
import { scrollTimeline } from "@/lib/scrollLoop";
import { useFolioStudy } from "@/context/FolioStudyContext";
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
  const projectStops = study?.projectStops;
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
        preface,
        portrait,
        bioVariant,
        fontsReady,
      };
      const next = calculateDetailsOverflowViewports(input);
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
    const onResize = () => {
      window.clearTimeout(debounce);
      debounce = window.setTimeout(update, RESIZE_DEBOUNCE_MS);
    };

    window.addEventListener("resize", onResize);
    return () => {
      window.clearTimeout(debounce);
      window.removeEventListener("resize", onResize);
    };
  }, [enabled, bioVariant, fontsReady, portrait, preface, projectStops]);

  useEffect(() => {
    lenisRef.current?.lenis?.resize();
    ScrollTrigger.refresh();
  }, [overflowViewports]);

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

  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
    window.scrollTo(0, 0);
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

  return { lenisRef, overflowViewports };
}
