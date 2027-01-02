"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import { SPACE } from "@/config/studySpace";
import { useAnimationContext } from "@/context/AnimationContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useProjectPost } from "@/context/WorkPreviewContext";
import { heroContent } from "@/data/content";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { IS_REPEAT_VISIT } from "@/lib/visitSession";
import { typeset } from "../Entrance/signature";
import { spacePose } from "../Power/motion";
import { Glass } from "./Glass";
import { Line } from "./Line";
import { compose, first, last, placeMasthead, type Frame } from "./layout";

const { lerp, smoothstep } = MathUtils;
const { close, entry } = SPACE;
const duration = IS_REPEAT_VISIT ? entry.repeat : entry.first;
const words = heroContent.subtitle.split(" ");
const caption = [words.slice(0, 5).join(" "), words.slice(5).join(" ")];

export default function Space() {
  const layout = useHeroLayout();
  const { leftX, rightX, viewport } = layout;
  const { startTrigger } = useAnimationContext();
  const study = useFolioStudy();
  const publication = study?.entryProgress;
  const Notes = study?.composition?.Notes;
  const Backdrop = study?.Backdrop;
  const { progressRef, loopProgressRef } = useHeroTransition();
  const reduced = usePrefersReducedMotion();
  const device = study?.device;
  const type = useMemo(() => compose(layout, device), [layout, device]);
  const intro = useRef(0);
  const frame = useRef<Frame | null>(null);
  const post = useProjectPost();

  useFrame((_, delta) => {
    const progress = progressRef.current;
    const alpha = 1 - caseStudyStage.dim;
    if (!startTrigger) intro.current = 0;
    else if (reduced || loopProgressRef.current > 0) intro.current = 1;
    else intro.current = Math.min(1, Math.max(progress * 4, intro.current + Math.min(delta, .07) / duration));
    const previous = frame.current;
    const reader = post?.reader.joined ? post.reader : null;
    const mark = reader?.mark;
    const unfold = reader?.progress;
    const wash = reader?.wash;
    if (previous?.type === type && previous.entry === intro.current && previous.progress === progress &&
      previous.alpha === alpha && previous.mark === mark && previous.unfold === unfold && previous.wash === wash) return;
    publication?.publish(intro.current);
    const pose = type.at(reduced && type.title ? Number(progress >= .4) : progress, publication ? 1 : intro.current);
    if (reader?.arriving && reader.progress < 1) {
      const { first, last } = spacePose(typeset(layout.size.width, layout.size.height), 0, 1, device);
      const unit = layout.pxTo3DWidth;
      pose.x = first.x * unit - viewport.width / 2;
      pose.surname = last.x * unit - viewport.width / 2;
      pose.size = first.size * unit;
      pose.y = pose.surnameY = viewport.height / 2 - first.y * unit + pose.size * SPACE.karla.baseline;
    }
    if (mark && unfold) placeMasthead(pose, mark, layout, unfold);
    frame.current = { ...pose, type, entry: intro.current, progress, alpha, wash, unfold, mark };
  }, -3);

  const width = rightX - leftX;
  const roleSize = width * SPACE.roles;
  const stickySize = width * CONFIG.heroLayout.PROFESSION_FONT_SIZE;
  const roleY = (f: Frame) => f.glassY - f.size * SPACE.roleDrop + roleSize / 2;
  const stickyY = (f: Frame) => f.y - f.size / 2;
  const footer = viewport.height * (.5 - SPACE.footer);
  const captionSize = width * SPACE.caption;
  const [leftRole, rightRole] = heroContent.professions;
  const lift = reduced ? 0 : viewport.height * SPACE.captionTravel;

  return (
    <>
      {Backdrop && <Backdrop frame={frame} />}
      <Glass frame={frame} reduced={reduced} signal={!!publication && !reduced} />
      <Line frame={frame} title="first" size={type.em} place={f => [f.x, f.y, f.size, 1]}>{first}</Line>
      <Line frame={frame} title="last" size={type.em} place={f => [f.surname, f.surnameY, f.size, 1]}>{last}</Line>
      {Notes ? <Notes frame={frame} /> : <>
        <Line frame={frame} size={roleSize} color="textStacked" place={f => [
          leftX, roleY(f), roleSize,
          1 - smoothstep(f.progress, 0, close.labels),
        ]}>{leftRole}</Line>
        <Line frame={frame} size={stickySize} right color="textStacked" place={f => [
          rightX, stickyY(f) + 1.1 * stickySize, stickySize, smoothstep(f.progress, close.stack, 1),
        ]}>{leftRole}</Line>
        <Line frame={frame} size={roleSize} right color="textStacked" place={f => [
          rightX, lerp(roleY(f), stickyY(f) - .1 * stickySize, smoothstep(f.progress, close.alignRole, close.fit)),
          lerp(roleSize, stickySize, f.closing), 1,
        ]}>{rightRole}</Line>
        {(study?.caption ?? caption).map((line, i) => (
          <Line key={line} frame={frame} size={captionSize} color="textSecondary" place={f => [
            leftX, footer + (1.1 - i * 1.2) * captionSize + f.progress * lift, captionSize,
            1 - smoothstep(f.progress, 0, close.labels),
          ]}>{line}</Line>
        ))}
      </>}
    </>
  );
}
