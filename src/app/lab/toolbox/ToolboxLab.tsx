"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { CRT_APPS } from "@/config/crtApps";
import { drawReader } from "@/lib/crtApps/safari";
import { setAppearance } from "@/lib/crtAppearance";
import { getFontFamily } from "@/lib/textMetrics";
import { Compact } from "./Compact";
import { study } from "./paint";
import { historyApps, sessions, tools, variants, type Variant } from "./studies";
import styles from "./toolbox.module.css";

const { width, height, traffic } = CRT_APPS;

const small = () => window.matchMedia("(max-width: 760px)");
function subscribe(callback: () => void) {
  const media = small();
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function Preview({ variant, dark }: { variant: Variant; dark: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [selection, select] = useState(variant === "A" ? tools.length : 0);
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const images = useRef(new Map<string, HTMLImageElement>());
  const compact = useSyncExternalStore(subscribe, () => small().matches, () => false);
  const layout = useMemo(() => study(variant, selection), [variant, selection]);
  const { targets, change, paint, caption, pressed } = layout;

  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    let disposed = false;
    const image = (src: string) => {
      let asset = images.current.get(src);
      if (!asset) {
        asset = new Image();
        images.current.set(src, asset);
        asset.src = src;
      }
      if (!asset.complete) asset.onload = render;
      return asset.complete && asset.naturalWidth ? asset : null;
    };
    const render = () => {
      if (disposed) return;
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      setAppearance(ctx, dark);
      drawReader(ctx, { section: "skills", tools: "today", hover, focus, font: getFontFamily(), image }, paint);
      ["#ff5f57", "#febc2e", "#28c840"].forEach((color, i) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(traffic.x + i * traffic.pitch, traffic.y, traffic.radius, 0, 2 * Math.PI);
        ctx.fill();
      });
    };
    render();
    document.fonts.ready.then(render);
    return () => { disposed = true; };
  }, [paint, hover, focus, dark, compact]);

  if (compact) return <div className={styles.compact} data-dark={dark}>
    <Compact variant={variant} selection={selection} select={select} layout={layout} />
  </div>;

  return <div className={styles.frame}>
    <div className={styles.window}>
      <canvas ref={ref} width={width * 2} height={height * 2} aria-hidden />
      {targets.map(({ id, x, y, width: w, height: h, label }, index) =>
        <button key={id} type="button" aria-label={label}
          aria-pressed={pressed(index)}
          onClick={() => select(change(index))}
          onPointerEnter={() => setHover(id)} onPointerLeave={() => setHover(null)}
          onFocus={e => setFocus(e.currentTarget.matches(":focus-visible") ? id : null)}
          onBlur={() => setFocus(null)}
          style={{ left: x / width * 100 + "%", top: y / height * 100 + "%", width: w / width * 100 + "%", height: h / height * 100 + "%" }}
        />
      )}
      <span className="sr-only" aria-live="polite">
        {variant === "A" && caption}
        {variant === "C" && [sessions[selection].stack, ...sessions[selection].history.map((line, i) => historyApps[i] + " " + line)].join(". ")}
      </span>
    </div>
  </div>;
}

export function ToolboxLab() {
  const query = useSearchParams();
  const variant = variants.find(id => id === query.get("v")) ?? "A";
  const [dark, setDark] = useState(true);
  return <main className={styles.lab}>
    <nav aria-label="Toolbox prototypes">
      {variants.map(id => <button key={id} aria-pressed={variant === id}
        onClick={() => window.history.replaceState(null, "", "?v=" + id)}>[ {id} ]</button>)}
      <button onClick={() => setDark(!dark)}>[ {dark ? "Light" : "Dark"} ]</button>
    </nav>
    <Preview key={variant} variant={variant} dark={dark} />
    <p>{variant === "A" ? "Select an app or a language." : variant === "B" ? "Switch the defaults or change a single file." : "Choose a project to see its history."}</p>
  </main>;
}
