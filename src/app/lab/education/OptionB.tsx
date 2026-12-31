"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { MeshStandardMaterial } from "three";
import { CONFIG } from "@/config/constants";
import { live, project } from "./controller";
import type { Metrics } from "./layoutMetrics";
import education from "./education.module.css";
import styles from "./optionB.module.css";

const initialAngle = -.28;

async function mountController(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const [THREE, { GLTFLoader }] = await Promise.all([
    import("three"),
    import("three/examples/jsm/loaders/GLTFLoader.js"),
  ]);
  if (signal.aborted) return;
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "low-power" });
  if (!context) return;
  const loader = new GLTFLoader();
  const url = CONFIG.workstation.CONTROLLER_MODEL_URL;
  if (url.includes("/packed/")) {
    const { MeshoptDecoder } = await import("three/examples/jsm/libs/meshopt_decoder.module.js");
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  const response = await fetch(url, { signal });
  if (!response.ok) return;
  const { scene: model } = await loader.parseAsync(await response.arrayBuffer(), "");
  if (signal.aborted) return;

  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setPixelRatio(2);
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 12);
  camera.position.z = 5;
  const pivot = new THREE.Group();
  const center = new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3());
  model.rotation.set(-Math.PI / 2, Math.PI, 0, "YXZ");
  model.position.copy(center).applyQuaternion(model.quaternion).negate();
  pivot.add(model);

  const key = new THREE.DirectionalLight(0xfff8ef, 2.6);
  key.position.set(-3, 5, 4);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 1.4, bottom: -1.4, far: 12 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -.0006;
  key.shadow.normalBias = .004;
  key.shadow.radius = 3;
  const rim = new THREE.DirectionalLight(0xe4eeff, 3.6);
  rim.position.set(3, 2, -2);
  scene.add(pivot, new THREE.HemisphereLight(0xf4f6ff, 0xc3b9b8, 1.92), key, rim);

  const finishes: Record<string, string> = {
    Front: "#deddd9", touch: "#ccd0d5", backlight: "#818cce",
    Analogs: "#222326", Buttons: "#323337", Triggers: "#37383c",
  };
  const materials = new Set<MeshStandardMaterial>();
  model.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    part.castShadow = true;
    part.receiveShadow = true;
    const material = part.material;
    materials.add(material);
    if (finishes[material.name]) material.color.set(finishes[material.name]);
    material.roughness = material.name === "Buttons" ? .32 : .54;
    material.metalness = .08;
  });

  let angle = initialAngle;
  let frame = 0;
  function paint() {
    frame = 0;
    pivot.rotation.set(.28, angle, -.14, "ZXY");
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const scale = Math.min(width / 2.1, height / 1.78);
    camera.right = width / (2 * scale);
    camera.top = height / (2 * scale);
    camera.left = -camera.right;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    paint();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  signal.addEventListener("abort", () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    model.traverse(part => {
      if (part instanceof THREE.Mesh) part.geometry.dispose();
    });
    materials.forEach(material => material.dispose());
    key.shadow.dispose();
    renderer.dispose();
  }, { once: true });

  return (rotation: number, red: boolean) => {
    angle = rotation;
    materials.forEach(material => {
      if (material.name === "Base") material.color.set(red ? "#e5362c" : "#26272a");
    });
    if (!frame) frame = requestAnimationFrame(paint);
  };
}

function Specimen() {
  const hint = useId();
  const canvas = useRef<HTMLCanvasElement>(null);
  const render = useRef<((angle: number, red: boolean) => void) | undefined>(undefined);
  const drag = useRef<{ id: number; x: number; origin: number; moved: boolean } | null>(null);
  const angle = useRef(initialAngle);
  const [ready, setReady] = useState(false);
  const [red, setRed] = useState(true);

  useEffect(() => {
    const surface = canvas.current!;
    const controller = new AbortController();
    const { signal } = controller;
    surface.addEventListener("webglcontextlost", () => setReady(false), { signal });
    surface.addEventListener("webglcontextrestored", () => setReady(true), { signal });
    mountController(surface, signal).then(draw => {
      if (!draw || signal.aborted) return;
      render.current = draw;
      setReady(true);
    }).catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (ready) render.current?.(angle.current, red);
  }, [ready, red]);

  function turn(value: number) {
    angle.current = value;
    render.current?.(angle.current, red);
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const start = drag.current;
    if (start?.id !== event.pointerId || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const offset = event.clientX - start.x;
    if (!start.moved && Math.abs(offset) < 5) return;
    start.moved = true;
    turn(start.origin + offset / event.currentTarget.clientWidth * Math.PI * 2);
  }

  return (
    <button className={styles.specimen} type="button" aria-label="Red controller finish"
      aria-pressed={red} aria-describedby={hint}
      data-ready={ready || undefined}
      title={ready ? "Drag to rotate · Click to change the finish" : "Change the finish"}
      onPointerDown={event => {
        if (!ready || !event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, x: event.clientX, origin: angle.current, moved: false };
      }}
      onPointerMove={move}
      onPointerCancel={() => { drag.current = null; }}
      onClick={event => {
        if (event.detail && drag.current?.moved) return;
        setRed(value => !value);
      }}
      onKeyDown={event => {
        if (!ready || event.metaKey || event.altKey || event.ctrlKey) return;
        if (event.key === "ArrowLeft") turn(angle.current - Math.PI / 8);
        else if (event.key === "ArrowRight") turn(angle.current + Math.PI / 8);
        else if (event.key === "Home") turn(initialAngle);
        else return;
        event.preventDefault();
      }}>
      <span id={hint} hidden>
        Press to switch between red and graphite.{ready && " Drag or use the left and right arrow keys to rotate. Home resets the view."}
      </span>
      <span className={styles.poster} aria-hidden="true" style={{ backgroundImage: `url(${project.preview})` }} />
      <canvas ref={canvas} aria-hidden="true" />
    </button>
  );
}

export function OptionB({ metrics, children }: { metrics: Metrics; children: React.ReactNode }) {
  const { column, em, heading, inset, start, inline, width } = metrics;
  const { action, label } = metrics.education.links[0];
  const indent = inline ? metrics.education.runs[0].x : 0;
  const pocket = !column && !inline ? (width > 23 * em ? "wide" : "narrow") : undefined;
  const plate = column ? Math.min(column * (inline ? .83 : .92), 14.5 * em)
    : Math.min(width * (pocket === "wide" ? .4 : .46), width - action.width - .6 * em, 10.5 * em);

  return (
    <div className={styles.master} data-margin={!!column || undefined} data-inline={inline || undefined}
      data-pocket={pocket} style={{
        "--column": column + "px",
        "--plate": plate + "px",
        "--headroom": heading - inset + .8 * em + "px",
        "--indent": indent + "px",
        "--meta": label.size + "px",
        "--action": width - label.x + "px",
        "--lift": action.height + "px",
        "--start": start + heading + "px",
      } as CSSProperties}>
      {children}
      <div className={styles.appendix}>
        <div className={styles.plate}>
          <Specimen />
        </div>
        <div className={styles.caption}>
          <span className={styles.legend}>Appendix A</span>
          <h4>{project.title}</h4>
        </div>
        <p>I modeled this controller in Blender, then used Three.js to let you customize each part.</p>
        <a className={styles.live} href={live} target="_blank" rel="noopener noreferrer"
          style={{ scrollMarginTop: start }} aria-label="Try it live · Controller Configurator, opens in a new tab">
          <span className={education.action}>Try it live</span>
        </a>
      </div>
    </div>
  );
}
