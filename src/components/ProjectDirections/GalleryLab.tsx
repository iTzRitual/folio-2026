"use client";

import { lazy, Suspense, useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import { advanceProjectFlight, createProjectFlight } from "@/lib/projectFlight";
import { advanceEntrance } from "@/lib/projectGallery";
import { PlayingFilm } from "./GalleryFilm";
import type { DirectionProps, GalleryFrame, StageDriver } from "./types";

const Editorial = lazy(() => import("./Editorial"));
const Cases = lazy(() => import("./Cases"));

interface GalleryProps extends Pick<DirectionProps, "width" | "height" | "reduced"> {
  direction: "b" | "c";
  driverRef: RefObject<StageDriver | null>;
}

export default function GalleryLab({ width, height, reduced, direction, driverRef }: GalleryProps) {
  const Gallery = direction === "b" ? Editorial : Cases;
  const root = useRef<HTMLDivElement>(null);
  const draw = useRef<((frame: GalleryFrame) => void) | null>(null);
  const [index, setIndex] = useState(-1);
  const manual = useRef<number | null>(null);
  const scroll = useRef(-1);
  const motion = useRef(createProjectFlight());
  const sample = useRef<GalleryFrame>({
    progress: 0, index: -1, focus: -1, visible: 0, exit: 0, enter: 0,
    pointerX: 0, pointerY: 0, time: 0, delta: 0,
  });
  const select = useCallback((i: number | null) => { manual.current = i; }, []);
  const onFrame = useCallback<DirectionProps["onFrame"]>(fn => {
    draw.current = fn;
    return () => { draw.current = null; };
  }, []);

  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    const flight = motion.current;
    const frame = sample.current;
    let pointer: PointerEvent | null = null;
    const point = (event: PointerEvent) => { pointer = event; };
    const clear = () => { pointer = null; manual.current = null; };
    const speed = CONFIG.projectFlight.POINTER_EASE;
    window.addEventListener("pointermove", point, { passive: true });
    document.documentElement.addEventListener("pointerleave", clear);
    driverRef.current = ({ top, fold, exit, visible, index, progress, dt }) => {
      if (!draw.current) return;
      if (scroll.current !== index) manual.current = null;
      scroll.current = index;
      frame.enter = advanceEntrance(frame.enter, visible, dt, reduced, false);
      const selected = frame.enter && index >= 0 ? manual.current ?? index : -1;
      if (selected !== frame.index) {
        frame.index = selected;
        setIndex(selected);
        node.hidden = selected < 0;
      }
      if (selected < 0) {
        if (flight.focus >= 0) advanceProjectFlight(flight, -1, 0, false, true, 0);
        return;
      }
      const inset = Math.max(0, Math.ceil(fold - top));
      const clip = inset ? `inset(${inset}px -25% -25%)` : "none";
      if (node.style.clipPath !== clip) node.style.clipPath = clip;
      const clamp = (x: number) => MathUtils.clamp(x, -1, 1);
      const px = pointer && !reduced ? clamp((pointer.clientX * 2 - window.innerWidth) / width) : 0;
      const py = pointer && !reduced ? clamp((pointer.clientY - top) * 2 / height - 1) : 0;
      frame.pointerX = reduced ? 0 : MathUtils.damp(frame.pointerX, px, speed, dt);
      frame.pointerY = reduced ? 0 : MathUtils.damp(frame.pointerY, py, speed, dt);
      advanceProjectFlight(flight, selected, progress, manual.current !== null, reduced, dt);
      frame.focus = flight.focus;
      frame.progress = progress;
      frame.visible = visible;
      frame.exit = exit;
      frame.delta = Math.min(dt, CONFIG.detailsReveal.MAX_FRAME_DELTA);
      frame.time += frame.delta;
      draw.current(frame);
    };
    return () => {
      window.removeEventListener("pointermove", point);
      document.documentElement.removeEventListener("pointerleave", clear);
      driverRef.current = null;
    };
  }, [driverRef, width, height, reduced]);

  return (
    <div ref={root} hidden={index < 0} data-gallery={direction} data-gallery-index={index}
      className="relative font-karla pointer-events-none" style={{ width, height }}>
      <PlayingFilm.Provider value={reduced ? -1 : index}>
        <Suspense fallback={null}>
          <Gallery width={width} height={height} reduced={reduced} index={Math.max(0, index)}
            select={select} onFrame={onFrame} />
        </Suspense>
      </PlayingFilm.Provider>
    </div>
  );
}
