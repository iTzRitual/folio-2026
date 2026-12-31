"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";
import type { MeshStandardMaterial } from "three";
import { CONFIG } from "@/config/constants";
import { live, project } from "./controller";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import type { Metrics } from "./layoutMetrics";
import shared from "./education.module.css";
import { ControllerFilm } from "@/components/ControllerFilm";
import { FocusAppendix, type AppendixStyle } from "./FocusAppendix";
import optionC from "./optionC.module.css";
import optionE from "./optionE.module.css";

const paper = CONFIG.qualifications;
const leaves = [
  [paper.BACK_TILT, "-next", "#bcbab7"],
  [paper.INNER_TILT, "-next", "#deddd9"],
  [paper.COVER_TILT, "", "#fff"],
] as const;

async function prepareModel(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const [three, { GLTFLoader }] = await Promise.all([import("three"), import("three/addons/loaders/GLTFLoader.js")]);
  if (signal.aborted || !canvas.getContext("webgl2", { alpha: true, antialias: true })) return;
  const response = await fetch(CONFIG.workstation.CONTROLLER_MODEL_URL, { signal });
  if (!response.ok) return;
  const { scene: model } = await new GLTFLoader().parseAsync(await response.arrayBuffer(), "");
  if (signal.aborted) return;

  const renderer = new three.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.shadowMap.enabled = true;
  const scene = new three.Scene();
  const camera = new three.OrthographicCamera(-1.1, 1.1, .825, -.825, .1, 20);
  camera.up.set(0, 0, 1);
  camera.position.set(-.7, 5, -2.8);
  camera.lookAt(0, 0, 0);
  const pivot = new three.Group();
  model.position.copy(new three.Box3().setFromObject(model).getCenter(new three.Vector3())).negate();
  pivot.add(model);
  const key = new three.DirectionalLight(0xfffcf8, 2.9);
  key.position.set(4, 4.5, 4);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -1.3, right: 1.3, top: 1.3, bottom: -1.3, near: 4, far: 11 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = .006;
  key.shadow.bias = -.0004;
  const rim = new three.DirectionalLight(0xdce9ff, 1.65);
  rim.position.set(-5, 1, -3);
  scene.add(pivot, new three.HemisphereLight(0xf6f8ff, 0xaaa19b, 2.1), key, rim);

  const materials = new Set<MeshStandardMaterial>();
  model.traverse(part => {
    if (!(part instanceof three.Mesh)) return;
    const material = part.material as MeshStandardMaterial;
    if (material.name === "Front") material.color.setHex(0xb9bec9);
    if (material.name === "touch") material.color.setHex(0xaab5ca);
    part.castShadow = material.name === "Buttons" || material.name === "Analogs";
    part.receiveShadow = !part.castShadow;
    materials.add(material);
  });
  const shell = [...materials].find(material => material.name === "Base");
  const ink = new three.Color("#16171b");
  const red = new three.Color("#d10012");
  const draw = (progress: number) => {
    pivot.rotation.set(-.11 - .16 * progress, .02 - .2 * progress, -.1 + .26 * progress);
    shell?.color.lerpColors(ink, red, progress * progress);
    renderer.render(scene, camera);
  };
  signal.addEventListener("abort", () => {
    model.traverse(part => {
      if (part instanceof three.Mesh) part.geometry.dispose();
    });
    materials.forEach(material => material.dispose());
    key.shadow.dispose();
    renderer.dispose();
  }, { once: true });
  return draw;
}

type Pull = {
  id: number;
  start: number;
  from: number;
  travel: number;
  x: number;
  time: number;
  speed: number;
};

function Insert({ start, left, page, travel }: { start: number; left: boolean; page?: number; travel: number }) {
  const film = page !== undefined;
  const styles = film ? optionE : optionC;
  const reduced = usePrefersReducedMotion();
  const [open, setOpen] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const insert = useRef<HTMLDivElement>(null);
  const pull = useRef<Pull | null>(null);
  const moved = useRef(false);
  const frame = useRef(0);
  const progress = useRef(0);
  const render = useRef<((value: number) => void) | undefined>(undefined);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    const controller = new AbortController();
    const fallback = () => {
      render.current = undefined;
      target.removeAttribute("data-ready");
    };
    target.addEventListener("webglcontextlost", fallback);
    prepareModel(target, controller.signal).then(draw => {
      if (!draw || controller.signal.aborted) return;
      draw(progress.current);
      render.current = draw;
      target.setAttribute("data-ready", "");
    }).catch(fallback);
    return () => {
      target.removeEventListener("webglcontextlost", fallback);
      controller.abort();
      fallback();
    };
  }, []);

  function place(value: number) {
    progress.current = value;
    insert.current?.style.setProperty("--pull", String(value));
    render.current?.(Math.min(1, Math.max(0, value)));
  }

  function settle(out: boolean, speed = 0) {
    cancelAnimationFrame(frame.current);
    setOpen(out);
    const target = Number(out);
    const distance = progress.current - target;
    if (reduced || Math.abs(distance) < .001) return place(target);
    const start = performance.now();
    const rate = 24;
    const release = (time: number) => {
      const t = Math.max(0, time - start) / 1000;
      const offset = (distance + (speed + rate * distance) * t) * Math.exp(-rate * t);
      if (t > .4 || Math.abs(offset) < .001) return place(target);
      place(target + offset);
      frame.current = requestAnimationFrame(release);
    };
    frame.current = requestAnimationFrame(release);
  }

  function grab(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || !insert.current) return;
    cancelAnimationFrame(frame.current);
    moved.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    pull.current = {
      id: event.pointerId, start: event.clientX, from: progress.current,
      travel: insert.current.offsetWidth * travel, x: event.clientX, time: event.timeStamp, speed: 0,
    };
  }

  function slide(event: PointerEvent<HTMLButtonElement>) {
    const drag = pull.current;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.start;
    if (!moved.current && Math.abs(dx) < 4) return;
    moved.current = true;
    drag.speed = (event.clientX - drag.x) / Math.max(8, event.timeStamp - drag.time);
    drag.x = event.clientX;
    drag.time = event.timeStamp;
    const value = drag.from + dx / drag.travel;
    const stop = Math.max(0, Math.min(1, value));
    place(stop + .07 * Math.tanh(value - stop));
  }

  function release(event: PointerEvent<HTMLButtonElement>) {
    const drag = pull.current;
    if (!drag || drag.id !== event.pointerId) return;
    pull.current = null;
    if (event.type !== "pointerup" || !moved.current) return settle(open);
    const velocity = event.timeStamp - drag.time < 75 ? drag.speed : 0;
    const out = Math.abs(velocity) > .35 ? velocity / drag.travel > 0 : progress.current >= .5;
    settle(out, Math.max(-9, Math.min(9, velocity * 1000 / drag.travel)));
  }

  return (
    <div className={styles.insert} ref={insert}>
      <div className={styles.pleat} aria-hidden="true"><span>{film ? `p. ${page}` : "Fig. 27"}</span></div>
      <div className={styles.leaf}>
        <button type="button" className={styles.pull} aria-pressed={open}
          aria-label="Pull out the Controller Configurator insert"
          style={{ scrollMarginTop: start }} onPointerDown={grab} onPointerMove={slide} onPointerUp={release}
          onLostPointerCapture={release} onPointerCancel={release}
          onClick={event => {
            if (!event.detail || !moved.current) settle(!open);
          }}
          onKeyDown={event => {
            if (event.key === "ArrowRight" || event.key === "ArrowLeft" || event.key === "Escape") {
              event.preventDefault();
              settle(event.key === (left ? "ArrowLeft" : "ArrowRight"));
            }
          }}>
          {film ? (
            <span className={shared.film}><ControllerFilm /></span>
          ) : (
            <span className={styles.model} aria-hidden="true">
              <canvas width="480" height="360" ref={canvas} />
              <span className={styles.poster} style={{ backgroundImage: `url(${project.preview})` }} />
            </span>
          )}
          <svg className={styles.arrow} aria-hidden="true" viewBox="0 0 20 12" fill="none" stroke="currentColor">
            <path d="M1 6h17m-5-5 5 5-5 5" />
          </svg>
        </button>
        <a className={styles.live} href={live} style={{ scrollMarginTop: start }} rel="noopener noreferrer" target="_blank"
          aria-label="Try it live · Controller Configurator, opens in a new tab">
          {film && <span className={styles.reference}>Appendix A</span>}
          <span className={shared.action}>{film ? project.title : "Try it live"}</span>
        </a>
      </div>
    </div>
  );
}

type PaperProps = { metrics: Metrics; children: React.ReactNode; publication?: Metrics["education"]["links"][number] };

export function OptionC(props: PaperProps) {
  return <Paper {...props} film={false} />;
}

export function OptionE(props: PaperProps) {
  return <Paper {...props} film />;
}

export function OptionF(props: PaperProps) {
  return <Paper {...props} film rail />;
}

export function OptionFocus(props: PaperProps) {
  return <Paper {...props} film rail focus="spread" />;
}

export function OptionG(props: PaperProps) {
  return <Paper {...props} film rail focus="glass" />;
}

export function OptionH(props: PaperProps) {
  return <Paper {...props} film rail focus="overlay" />;
}

export function OptionI(props: PaperProps) {
  return <Paper {...props} film rail focus="note" />;
}

export function OptionJ(props: PaperProps) {
  return <Paper {...props} film rail focus="cinema" />;
}

function Paper({ metrics, children, film, rail, focus, publication }: PaperProps & { film: boolean; rail?: boolean; focus?: AppendixStyle }) {
  const { education, em, width, inline, start } = metrics;
  const styles = film ? optionE : optionC;
  const left = !film && inline && metrics.column > 8 * em;
  const wide = film ? width >= 35 * em : inline;
  const travel = film ? (wide ? .18 : .15) : (left ? -.32 : .32);
  const { thesis, label, href, cover } = publication ?? education.links[0];
  const source = useRef<HTMLSpanElement>(null);
  const dismiss = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => dismiss.current?.(), []);
  if (!thesis || !cover) return children;
  const appendix = thesis.id === "master";
  const narrow = width < paper.PROGRAM_WIDTH * em;
  const annotated = focus === "overlay" || focus === "note" || focus === "cinema";
  const preview = education.links[0].appendix;
  const inset = appendix && annotated && preview && preview.expanded > preview.width ? preview.expanded : undefined;

  const pdf = href + "#page=" + thesis.entry;
  const read = async (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    const caller = event.currentTarget;
    try {
      const { openThesis } = await import("@/components/ThesisReader/reader");
      if (caller.isConnected && source.current) dismiss.current = openThesis(thesis, caller, source.current);
    } catch {
      window.location.assign(pdf);
    }
  };

  return (
    <div className={styles.master} data-rail={rail || undefined} data-plain={!appendix || undefined} data-left={left || undefined} data-inline={wide || undefined} data-narrow={narrow || undefined}
      data-annotated={inset ? true : undefined}
      style={{
        "--meta": label.size + "px",
        "--inset": inset && inset + "px",
        "--actions": rail && inline ? width - label.x + "px" : undefined,
        "--indent": film ? education.runs[0].x + "px" : undefined,
        "--cover": cover.width + "px",
        "--travel": film ? travel : undefined,
        "--unit": Math.min(em, width / 24) + "px",
        "--field": education.runs[0].size + "px",
        "--year": education.runs[1].size + "px",
      } as CSSProperties}>
      <div className={styles.record}>
        <div className={styles.heading}>
          <h3>{thesis.field}</h3>
          {rail ? <span className={styles.program}>{thesis.degree} <time>{thesis.year}</time></span> : <>
            <span>{thesis.degree}</span>
            <time>{thesis.year}</time>
          </>}
        </div>
        <p>Specialization in {thesis.specialization}</p>
        <div className={styles.school}>
          <span>{thesis.institution}</span>
          <span>{thesis.grade} / 5.00{thesis.honors && " · With honors"}</span>
        </div>
      </div>
      <div className={styles.caption}>
        <p>{thesis.title}</p>
        {appendix && !focus && (film
          ? wide && <p>I modeled the controller in Blender and built the configurator in Three.js.</p>
          : <p>For Appendix A, I modeled the gamepad in Blender and built the {project.title} with Three.js.</p>)}
      </div>
      <a className={styles.read} href={pdf} onClick={read} target="_blank" rel="noopener noreferrer"
        style={{ scrollMarginTop: start }} aria-haspopup="dialog" aria-label={`View thesis · ${thesis.field}, PDF in Polish`}>
        <span className={shared.stack} ref={source} aria-hidden="true">
          {leaves.map(([tilt, suffix, tint]) => (
            <span key={tilt} style={{
              backgroundColor: tint,
              backgroundImage: `url(/theses/${thesis.id}${suffix}.webp)`,
              rotate: -tilt + "deg",
              "--fan": -Math.sign(tilt) * paper.FAN + "deg",
            } as CSSProperties} />
          ))}
        </span>
        <span className={shared.action}>{label.text}</span>
        <span className={styles.language}>PDF · PL</span>
      </a>
      {appendix && (focus ? <FocusAppendix start={start} extent={width} variant={focus} inset={inset} /> : rail ? (
        <a className={styles.preview} href={live} target="_blank" rel="noopener noreferrer"
          style={{ scrollMarginTop: start }} aria-label="Appendix A · Controller Configurator, opens in a new tab">
          <span className={shared.film}><ControllerFilm /></span>
          <span className={styles.prompt} aria-hidden="true">
            <span className={shared.action}>Appendix A</span>
            <span className={shared.action}>Try it live</span>
          </span>
        </a>
      ) : <Insert start={start} left={left} page={film ? thesis.entry : undefined} travel={travel} />)}
    </div>
  );
}
