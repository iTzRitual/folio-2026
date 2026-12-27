"use client";

import { useRef, useLayoutEffect } from "react";
import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import { useGSAP } from "@gsap/react";
import { CONFIG } from "../config/constants";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

gsap.registerPlugin(SplitText);

interface AnimatedRevealTextProps {
  children: React.ReactNode;
  delay?: number;
  blockColor?: string;
  stagger?: number;
  duration?: number;
  onReveal?: (index: number) => void;
  direction?: "leftToRight" | "rightToLeft";
  startTrigger?: boolean;
}

export function AnimatedRevealText({
  children,
  delay = 0,
  blockColor = "var(--text-primary)",
  stagger = CONFIG.copy.STAGGER,
  duration = CONFIG.copy.DURATION,
  onReveal,
  direction = "leftToRight",
  startTrigger = true,
}: AnimatedRevealTextProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const onRevealRef = useRef(onReveal);
  useLayoutEffect(() => {
    onRevealRef.current = onReveal;
  }, [onReveal]);

  useGSAP(
    () => {
      const root = containerRef.current;
      if (!root || !startTrigger) return;

      const elements = Array.from(root.children);
      if (prefersReducedMotion) {
        const call = gsap.delayedCall(delay, () => {
          elements.forEach((_, index) => onRevealRef.current?.(index));
        });
        return () => call.kill();
      }

      const lines: Element[] = [];
      const blocks: HTMLDivElement[] = [];
      const splits = elements.map((element) => {
        const split = SplitText.create(element, {
          type: "lines",
          linesClass: "block-line++",
          lineThreshold: CONFIG.copy.LINE_THRESHOLD,
        });

        split.lines.forEach((line) => {
          const wrapper = document.createElement("div");
          wrapper.className = "block-line-wrapper";
          line.replaceWith(wrapper);
          wrapper.appendChild(line);

          const block = document.createElement("div");
          block.className = "block-revealer";
          block.style.backgroundColor = blockColor;
          wrapper.appendChild(block);

          lines.push(line);
          blocks.push(block);
        });
        return split;
      });

      const initialOrigin =
        direction === "leftToRight" ? "left center" : "right center";
      const exitOrigin =
        direction === "leftToRight" ? "right center" : "left center";

      gsap.set(lines, { opacity: 0 });
      gsap.set(blocks, { scaleX: 0, transformOrigin: initialOrigin });

      blocks.forEach((block, index) => {
        const tl = gsap.timeline({ delay: delay + index * stagger });

        tl.to(block, { scaleX: 1, duration: duration, ease: "power4.inOut" });
        tl.set(lines[index], { opacity: 1 });
        tl.call(() => onRevealRef.current?.(index));
        tl.set(block, { transformOrigin: exitOrigin });
        tl.to(block, { scaleX: 0, duration: duration, ease: "power4.inOut" });
        // The stylesheet promotes every revealer to its own compositor layer.
        // The wipe is one-shot, so holding those layers for the rest of the
        // session is pure memory — and there is one per split line.
        tl.set(block, { willChange: "auto" });
      });

      return () => splits.forEach((split) => split.revert());
    },
    {
      scope: containerRef,
      revertOnUpdate: true,
      dependencies: [
        delay,
        blockColor,
        stagger,
        duration,
        direction,
        startTrigger,
        prefersReducedMotion,
      ],
    },
  );

  return (
    <div ref={containerRef} data-copy-wrapper="true" style={{ visibility: startTrigger ? undefined : "hidden" }}>
      {children}
    </div>
  );
}
