import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { Vector3, type Group } from "three";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import { foldStep } from "./fold";
import { arcStep } from "@/lib/rail/arcStep";
import { CONFIG } from "@/config/constants";
import { curvedRail, RAIL } from "@/config/studyRail";
import { useProjectPost } from "@/context/WorkPreviewContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { curlUniforms } from "@/lib/detailsCurl";
import { projectProjection } from "@/lib/projectGallery";
import type { ProjectionState } from "../../Projection/types";
import type { RailLayout, Transport } from "@/lib/rail/transport";
import type { Spine } from "@/lib/rail/spine";
import type { Coast } from "@/lib/rail/coast";
import { reel } from "./materials";

type Props = Pick<ProjectionState, "gate"> & {
  grid: RailLayout;
  motion: Transport;
  spine?: Spine;
  coast?: Coast;
};

export function Gesture({ grid, motion, gate, spine, coast }: Props) {
  const { pxTo3DWidth: unit, size } = useHeroLayout();
  const group = useRef<Group>(null);
  const post = useProjectPost();
  const surface = useRef<HTMLDivElement>(null);
  const center = useRef(new Vector3());
  const width = grid.step * projectProjection;
  const height = grid.height * projectProjection;
  const pointer = useRef<number | null>(null);
  const press = useRef({ x: 0, y: 0, project: NaN });
  const boundary = (grid.film * .5 + grid.height * RAIL.motion.hitPadding) * projectProjection;
  const fold = grid.mode === "fold";
  const direction = (x: number, y: number) => {
    const dx = x - size.width / 2;
    if (spine) return spine.pick(dx / height, .5 - y / height, motion.position);
    if (fold) return foldStep(dx / width, motion.focusX, motion.bend);
    if (grid.mode === "arc" || grid.mode === "invert") return arcStep(dx / width, motion.focusX);
    return Math.abs(dx) > boundary ? Math.sign(dx) : 0;
  };

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return;
      if (!gate.current.visible || !surface.current || surface.current.hidden || document.querySelector("dialog[open]")) return;
      if (event.target instanceof Element && event.target.closest("input,textarea,select,button,a,[contenteditable],[role=slider]") &&
        !event.target.closest("[data-sequence-picker]")) return;
      const rect = surface.current.getBoundingClientRect();
      if (rect.top + rect.height * .5 > innerHeight || surface.current.style.clipPath) return;
      event.preventDefault();
      motion.step(event.key === "ArrowRight" ? 1 : -1);
    }

    function wheel(event: WheelEvent) {
      if (!(event.target instanceof Node) || !surface.current?.contains(event.target)) return;
      if (event.ctrlKey || event.metaKey || !gate.current.visible) return;
      const shift = event.shiftKey && Math.abs(event.deltaX) < 1;
      if (!shift && Math.abs(event.deltaX) <= Math.abs(event.deltaY) * 1.15) return;
      const delta = shift ? event.deltaY : event.deltaX;
      if (!delta) return;
      event.stopPropagation();
      if (event.cancelable) event.preventDefault();
      const scale = event.deltaMode === 1 ? grid.em : event.deltaMode === 2 ? width : 1;
      motion.wheel(delta * scale, width);
    }
    function touch(event: TouchEvent) {
      if (pointer.current !== null && motion.dragging && event.touches.length === 1 && event.cancelable) {
        event.preventDefault();
      }
    }

    if (coast) window.addEventListener("touchmove", touch, { passive: false, capture: true });
    window.addEventListener("wheel", wheel, { passive: false, capture: true });
    window.addEventListener("keydown", key);
    return () => {
      if (coast) window.removeEventListener("touchmove", touch, true);
      window.removeEventListener("wheel", wheel, true);
      window.removeEventListener("keydown", key);
    };
  }, [motion, gate, width, grid.em, coast]);

  useFrame(() => {
    if (!surface.current || !group.current) return;
    const zone = surface.current;
    const y = group.current.getWorldPosition(center.current).y;
    const inset = Math.max(0, Math.ceil(height * .5 + (y - curlUniforms.uCurlFoldY.value) / unit * projectProjection));
    const enabled = gate.current.visible && inset < height && caseStudyStage.progress < .001;
    if (zone.hidden === enabled) zone.toggleAttribute("hidden", !enabled);
    const clip = inset ? "inset(" + inset + "px 0 0)" : "";
    if (zone.style.clipPath !== clip) zone.style.clipPath = clip;
  });

  function cancel() {
    motion.end(performance.now(), true);
    pointer.current = null;
    if (surface.current) surface.current.style.cursor = "grab";
  }

  return (
    <group ref={group} position={[0, -(grid.top + grid.height * .5) * unit, 0]}>
      <PortfolioHtml center>
        <div ref={surface} data-project-strip="" aria-hidden="true" className="pointer-events-auto" hidden
          style={{ width: fold ? width * 2 : size.width, height, cursor: "grab", userSelect: "none", touchAction: "pan-y pinch-zoom" }}
          onPointerDown={e => {
            if (e.button !== 0 || !e.isPrimary || pointer.current !== null) return;
            pointer.current = e.pointerId;
            if (coast) {
              const dir = direction(e.clientX, e.nativeEvent.offsetY);
              press.current = { x: e.clientX, y: e.clientY, project: dir === null ? NaN : motion.active + dir };
            }
            e.currentTarget.setPointerCapture(e.pointerId);
            motion.begin(e.clientX, e.timeStamp);
          }}
          onPointerMove={e => {
            if (!e.isPrimary) return;
            if (coast && e.pointerType !== "mouse") {
              if (pointer.current !== e.pointerId) return;
              const dy = Math.abs(e.clientY - press.current.y);
              const dx = Math.abs(e.clientX - press.current.x);
              if (!motion.dragging && dy >= RAIL.motion.threshold && dy > dx) {
                cancel();
                return;
              }
              if (!motion.dragging && dx < dy * 1.3) return;
            }
            if (fold || curvedRail(grid.mode)) motion.aim((e.clientX - size.width * (spine?.focus ?? .5)) / width, 1 - 2 * e.nativeEvent.offsetY / height);
            const travel = grid.compact && coast && e.pointerType === "touch"
              ? Math.min(width, size.width * CONFIG.mobile.STUDIO.RAIL.swipe) : width;
            const drag = pointer.current === e.pointerId && motion.pull(e.clientX, e.timeStamp, travel);
            const dir = direction(e.clientX, e.nativeEvent.offsetY);
            if (e.pointerType === "mouse") coast?.inspect(e.movementX, e.movementY, dir === null ? null : motion.active + dir);
            const open = coast ? dir === 0 : !!dir;
            e.currentTarget.style.cursor = drag ? "grabbing" : dir === null ? "auto" : open ? "pointer" : "grab";
          }}
          onPointerUp={e => {
            if (pointer.current !== e.pointerId) return;
            const moved = motion.end(e.timeStamp);
            pointer.current = null;
            const dir = direction(e.clientX, e.nativeEvent.offsetY);
            const down = press.current;
            const near = Math.hypot(e.clientX - down.x, e.clientY - down.y) < RAIL.motion.threshold;
            if (!moved && dir !== null && (!coast || near && motion.active + dir === down.project)) {
              if (dir && grid.mode === "finite" && coast) coast.step(dir, motion.active);
              else if (dir) motion.step(dir);
              else if (coast && post?.hrefFor(motion.active)) post.enter(motion.active, false);
              else if (coast) window.open(reel[motion.active].project.link, "_blank", "noopener,noreferrer");
            }
            e.currentTarget.style.cursor = (coast ? dir === 0 : !!dir) ? "pointer" : "grab";
          }}
          onPointerLeave={() => {
            motion.aim(0, 0);
            coast?.leave();
          }}
          onPointerCancel={cancel}
          onLostPointerCapture={() => { if (pointer.current !== null) cancel(); }} />
      </PortfolioHtml>
    </group>
  );
}
