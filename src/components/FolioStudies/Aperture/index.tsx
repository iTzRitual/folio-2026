"use client";

import Image from "next/image";
import { useRef } from "react";
import { preload } from "react-dom";
import { ENTRANCE } from "@/config/studyEntrance";
import { APERTURE } from "@/config/studyAperture";
import { OFFSET } from "@/config/studyOffset";
import { PORTRAIT } from "@/config/studyPortrait";
import { bioImage, heroContent } from "@/data/content";
import type { OpeningProps } from "../Entrance";
import { typeset, type SignatureLayout } from "../Entrance/signature";
import { useOpeningFrame } from "../Entrance/useOpeningFrame";
import { compose, destination, timing } from "./motion";
import css from "./Aperture.module.css";

const [firstName, surname] = heroContent.title.split(" ");
const initial = compose(0, 0, destination(typeset(16, 10)));
const tracking = `${OFFSET.tracking}em`;
const { image, crop } = APERTURE;
const [eyeX, eyeY] = PORTRAIT.eyes;
const portrait = {
  width: `${100 * image.width / crop.width}%`,
  left: `${50 - 100 * eyeX * image.width / crop.width}%`,
  top: `${50 - 100 * (1 - eyeY) * image.height / crop.height}%`,
  transformOrigin: `${eyeX * 100}% ${(1 - eyeY) * 100}%`,
};

export default function Aperture(props: OpeningProps) {
  preload("/folio-studies/aperture/lake.webp", { as: "image", fetchPriority: "low" });
  preload(bioImage.src, { as: "image", crossOrigin: "anonymous", fetchPriority: "low" });
  const paper = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLSpanElement>(null);
  const last = useRef<HTMLSpanElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const lake = useRef<HTMLDivElement>(null);
  const coast = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLDivElement>(null);
  const motion = useRef({ time: 0, progress: 0, intro: -1, layout: null as SignatureLayout | null });

  useOpeningFrame(props, timing.end, ({ layout, loading, elapsed, reveal }) => {
    const prev = motion.current;
    const dt = Math.max(0, Math.min(ENTRANCE.frameLimitMs, elapsed - prev.time));
    prev.time = elapsed;
    const next = prev.progress + (loading - prev.progress) * -Math.expm1(-dt / timing.followMs);
    if (Math.abs(next - prev.progress) <= .00001 && reveal === prev.intro && prev.layout === layout) return;
    prev.progress = next;
    prev.intro = reveal;
    prev.layout = layout;
    const pose = compose(next, reveal, destination(layout));
    first.current!.style.transform = pose.first;
    last.current!.style.transform = pose.last;
    lens.current!.style.transform = pose.lens;
    lens.current!.style.clipPath = pose.shutter;
    lens.current!.style.opacity = String(pose.density);
    lake.current!.style.transform = pose.lake;
    coast.current!.style.transform = pose.coast;
    coast.current!.style.opacity = String(pose.cut);
    light.current!.style.opacity = String(pose.glint);
    paper.current!.style.opacity = String(pose.fade);
  });

  return (
    <div className={css.sheet} aria-hidden="true">
      <div className={css.paper} ref={paper}>
        <span ref={first} className={css.word} style={{ transform: initial.first, letterSpacing: tracking }}>
          {firstName}
        </span>
        <span ref={last} className={css.word} style={{ transform: initial.last, letterSpacing: tracking }}>
          {surname}
        </span>
      </div>
      <div ref={lens} className={css.lens} style={{ transform: initial.lens, clipPath: initial.shutter }}>
        <div ref={lake} className={css.lake} style={{ transform: initial.lake }} />
        <div ref={coast} className={css.coast} style={{ transform: initial.coast }}>
          <Image unoptimized loading="eager" crossOrigin="anonymous" alt="" src={bioImage.src}
            style={portrait} width={image.width} height={image.height} />
        </div>
        <div ref={light} className={css.light} />
      </div>
    </div>
  );
}
