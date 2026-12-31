"use client";

import { Suspense, useCallback, useState } from "react";
import type { Mesh } from "three";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { CONFIG, FONTS } from "@/config/constants";
import type { DetailsLayout } from "@/lib/detailsLayout";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { DetailsText } from "./DetailsText";
import { MacroPad } from "./MacroPad";

type Props = { layout: DetailsLayout["tools"]; ready: boolean };

type Selection = { shown: number; pending?: number; instant?: boolean };

function captionInk(count: number, publish: () => void) {
  const ready = new Set<Mesh>();
  let start: number | null = null;
  let complete = false;
  return {
    onSync(mesh: Mesh) {
      if (start !== null) return;
      ready.add(mesh);
      if (ready.size === count) {
        start = performance.now();
        ready.clear();
        publish();
      }
    },
    progress(instant: boolean) {
      if (complete) return 1;
      if (start === null) return 0;
      const t = instant ? 1 : Math.min(1, (performance.now() - start) / CONFIG.toolkit.CAPTION_MS);
      complete = t === 1;
      return 1 - (1 - t) ** 3;
    },
  };
}

export function Toolkit({ layout, ready }: Props) {
  const [{ shown, pending, instant }, select] = useState<Selection>({ shown: 0 });
  const activate = useCallback((index: number, instant = false) => {
    select((state) => {
      if (index === (state.pending ?? state.shown)) return state;
      return index === state.shown ? { shown: index } : { shown: state.shown, pending: index, instant };
    });
  }, []);
  return (
    <>
      <Suspense fallback={null}>
        <MacroPad pad={layout.pad} active={pending ?? shown} activate={activate} ready={ready} />
      </Suspense>
      {[shown, pending].map((index) => {
        if (index === undefined) return null;
        const runs = layout.content[index];
        const publish = () => select((s) => (s.pending === index ? { shown: index, instant: s.instant } : s));
        return (
          <Caption
            key={index + "-" + runs.length}
            runs={runs}
            instant={instant}
            ready={ready}
            publish={index === pending ? publish : undefined}
          />
        );
      })}
    </>
  );
}

function Caption({
  runs,
  instant,
  ready,
  publish,
}: {
  runs: Props["layout"]["content"][number];
  ready: boolean;
  instant?: boolean;
  publish?: () => void;
}) {
  const { pxTo3DWidth: unit, pxTo3DHeight: vertical } = useHeroLayout();
  const [ink] = useState(() => (publish ? captionInk(runs.length, publish) : null));
  const reduced = usePrefersReducedMotion();
  const caption = ink ? { pending: !!publish, progress: () => ink.progress(reduced || !!instant) } : undefined;
  const { BODY_DELAY, BODY_STAGGER_STEP } = CONFIG.detailsTimings;
  return (
    <>
      {runs.map((run, i) => (
        <DetailsText
          key={i}
          text={run.text}
          position={[run.x * unit, -run.y * vertical, 0]}
          anchorX="left"
          anchorY="top"
          calculatedFontSize={run.size * unit}
          pixelFontSize={run.size}
          font={FONTS.karlaLight}
          fontWeightClass="font-light"
          role={run.role}
          startTrigger={ready}
          quiet={!!ink}
          onSync={ink?.onSync}
          caption={caption}
          delay={ink ? 0 : BODY_DELAY + (i ? BODY_STAGGER_STEP : 0)}
          letterSpacing={CONFIG.toolkit.TRACK}
          htmlLetterSpacingOffset={0}
        />
      ))}
    </>
  );
}
