"use client";

import dynamic from "next/dynamic";
import { type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { CRT_APPS } from "@/config/crtApps";
import { SafariEdition } from "@/lib/crtApps/edition";
import { DETAILS_SECTION_KEYS } from "@/data/detailsContent";
import { drawReader } from "@/lib/crtApps/safari";
import { setAppearance } from "@/lib/crtAppearance";
import { getFontFamily } from "@/lib/textMetrics";
import { Compact } from "./Compact";
import { study } from "./paint";
import { historyApps, sessions, tools, variants, type Variant } from "./studies";
import styles from "./toolbox.module.css";

const Stack = dynamic(() => import("./Stack"), { ssr: false });
const choices = [...variants, "D"] as const;
const instructions = {
  A: "Select an app or a language.",
  B: "Switch the defaults or change a single file.",
  C: "Choose a project to see its history.",

};
const blank = () => {};

const { width, height, traffic } = CRT_APPS;

const small = () => window.matchMedia("(max-width: 760px)");
function subscribe(callback: () => void) {
  const media = small();
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function SafariFrame({ dark, hover = null, focus = null, paint = blank, children }: {
  dark: boolean;
  hover?: string | null;
  focus?: string | null;
  paint?: ReturnType<typeof study>["paint"];
  children: ReactNode;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const images = useRef(new Map<string, HTMLImageElement>());
  const [edition] = useState(() => {
    const state = new SafariEdition();
    state.cursor = DETAILS_SECTION_KEYS.length;
    state.passage.update("tools", 0, true);
    return state;
  });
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
      drawReader(ctx, { edition, section: "skills", tools: true, hover, focus, font: getFontFamily(), image }, paint);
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
  }, [edition, paint, hover, focus, dark]);

  return <div className={styles.frame}>
    <div className={styles.window}>
      <canvas ref={ref} width={width * 2} height={height * 2} aria-hidden />
      {children}
    </div>
  </div>;
}

function Preview({ variant, dark, compact }: { variant: Variant; dark: boolean; compact: boolean }) {
  const [selection, select] = useState(variant === "A" ? tools.length : 0);
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const layout = useMemo(() => study(variant, selection), [variant, selection]);
  const { targets, change, paint, caption, pressed } = layout;

  if (compact) return <div className={styles.compact} data-dark={dark}>
    <Compact variant={variant} selection={selection} select={select} layout={layout} />
  </div>;

  return <SafariFrame {...{ dark, hover, focus, paint }}>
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
  </SafariFrame>;
}

export function ToolboxLab() {
  const query = useSearchParams();
  const variant = choices.find(id => id === query.get("v")) ?? "D";
  const compact = useSyncExternalStore(subscribe, () => small().matches, () => false);
  const [dark, setDark] = useState(true);
  const stack = <Stack dark={dark} compact={compact} />;
  return <main className={styles.lab}>
    <nav aria-label="Toolbox prototypes">
      {choices.map(id => <button key={id} aria-pressed={variant === id}
        onClick={() => window.history.replaceState(null, "", "?v=" + id)}>[ {id} ]</button>)}
      <button onClick={() => setDark(!dark)}>[ {dark ? "Light" : "Dark"} ]</button>
    </nav>
    {variant === "D" ? (compact ? stack : <SafariFrame dark={dark}>{stack}</SafariFrame>)
      : <Preview key={variant} variant={variant} dark={dark} compact={compact} />}
    {variant !== "D" && <p>{instructions[variant]}</p>}
  </main>;
}
