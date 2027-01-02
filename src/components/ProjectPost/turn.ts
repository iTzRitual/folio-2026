import { Color, FramebufferTexture, LinearFilter, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector4, type Camera, type WebGLRenderer } from "three";
import { POST_MOTION } from "@/config/projectPost";
import type { IndexTurn } from "./Surface";
import styles from "./post.module.css";

export type TurnKind = "roll" | "wipe";
type Selection = { dialog: HTMLDialogElement; button: HTMLButtonElement; change: () => void };

const vertexShader = `
uniform vec4 rect;
varying vec2 point;

void main() {
  point = uv;
  gl_Position = vec4((rect.xy + uv * rect.zw) * 2. - 1., 0., 1.);
}
`;

const fragmentShader = `
uniform sampler2D previous;
uniform sampler2D current;
uniform float time;
uniform float direction;
uniform float anchor;
uniform bool fromTop;
uniform bool incoming;
uniform vec3 paper;
varying vec2 point;

void main() {
  vec2 p = point;
  #ifdef ROLL
    float rest = 1. - time;
    float t = 1. - rest * rest * rest * rest;
    float sweep = 4. * t * (1. - t);
    float y = direction > 0. ? p.y : 1. - p.y;
    float x = 2. * p.x - 1.;
    float arc = 1. - x * x;
    float edge = t + sweep * (.048 * arc - .018);
    float distanceToEdge = y - edge;
    float bend = sweep * (1. - smoothstep(0., .16, abs(distanceToEdge)));
    float folded = distanceToEdge * (1. + bend * .55) + step(distanceToEdge, 0.);
    float exitCurl = 0.;
    if (distanceToEdge > 0.) {
      float rush = smoothstep(0., .26, t) * (1. - smoothstep(.56, 1., t));
      exitCurl = rush * smoothstep(.32, 1., y);
      folded *= 1. + exitCurl * (.24 * x * x - .09);
      p.x = .5 + .5 * x * (1. + exitCurl * .32);
    }
    p.y = direction > 0. ? folded : 1. - folded;
    p.x = .5 + (p.x - .5) * (1. + bend * .044);
    float rim = smoothstep(.84, 1., y) * min(1., sweep * 2.5);
    float shade = max(smoothstep(.18, .98, bend), mix(rim, 1., .22 * exitCurl));
  #else
    float t = time * time * (3. - 2. * time);
    float sweep = 4. * t * (1. - t);
    vec2 axis = fromTop ? vec2(1. - p.y, p.x) : p;
    float edge = t + (.034 - .15 * abs(anchor - axis.y)) * sweep;
    float distanceToEdge = axis.x - edge;
    float bend = sweep * (1. - smoothstep(0., .19, abs(distanceToEdge)));
    axis.x -= distanceToEdge < 0. ? (1. - t) * .065 * axis.x : t * .05 * (1. - axis.x);
    axis.y += direction * bend * (axis.y - anchor) * .045;
    p = fromTop ? vec2(axis.y, 1. - axis.x) : axis;
    float shade = min(1., sweep * 2.) * (1. - smoothstep(.009, .036, abs(distanceToEdge)));
  #endif
  vec3 colour = distanceToEdge < 0. ? (incoming ? texture2D(current, p).rgb : paper) : texture2D(previous, p).rgb;
  gl_FragColor = vec4(mix(colour, paper, shade), 1.);
}
`;

function createOverlay(mode: TurnKind) {
  const mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    vertexShader, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false,
    defines: mode === "roll" ? { ROLL: 1 } : {},
    uniforms: {
      time: { value: 0 }, incoming: { value: false }, previous: { value: null }, current: { value: null },
      rect: { value: new Vector4() }, direction: { value: 1 }, fromTop: { value: false },
      anchor: { value: 0 }, paper: { value: new Color() },
    },
  }));
  mesh.frustumCulled = false;
  return mesh;
}

function plate(gl: WebGLRenderer, { dialog, button }: Selection, mode: TurnKind, mesh: ReturnType<typeof createOverlay>) {
  const { width, height } = gl.domElement;
  const article = dialog.querySelector("article")!.getBoundingClientRect();
  const active = dialog.querySelector("[data-post-index] [aria-current]")!;
  const target = button.getBoundingClientRect();
  const boundary = dialog.querySelector("[data-post-mast]")!.getBoundingClientRect().bottom;
  const nav = button.parentElement!.getBoundingClientRect();
  const fromTop = nav.width > article.width;
  const top = fromTop ? Math.max(boundary, nav.bottom) : boundary;
  const x = Math.max(0, Math.floor((article.left - 10) * width / dialog.clientWidth));
  const w = Math.min(width, Math.ceil((article.right + 10) * width / dialog.clientWidth)) - x;
  const h = Math.round(height * (1 - top / dialog.clientHeight));
  if (w < 1 || h < 1) return;
  const anchor = fromTop
    ? ((target.left + target.width / 2) * width / dialog.clientWidth - x) / w
    : (dialog.clientHeight - target.top - target.height / 2) / (dialog.clientHeight - top);
  const origin = new Vector2(x, 0);
  const texture = () => {
    const map = new FramebufferTexture(w, h);
    map.magFilter = map.minFilter = LinearFilter;
    return map;
  };
  const previous = texture();
  const current = texture();
  gl.copyFramebufferToTexture(previous, origin);
  const uniforms = mesh.material.uniforms;
  const { time } = uniforms;
  time.value = 0;
  uniforms.previous.value = previous;
  uniforms.current.value = current;
  uniforms.rect.value.set(x / width, 0, w / width, h / height);
  uniforms.direction.value = active.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : -1;
  uniforms.fromTop.value = fromTop;
  uniforms.anchor.value = Math.max(0, Math.min(1, anchor));
  uniforms.paper.value.set(getComputedStyle(dialog).getPropertyValue("--bg").trim()).convertLinearToSRGB();
  dialog.classList.add(styles.turning);
  dialog.setAttribute("data-turning", "");
  let elapsed = 0;
  let waiting = 0;
  const controller = new AbortController();
  let interrupted = false;
  const interrupt = () => { interrupted = true; };
  for (const event of ["wheel", "touchmove", "keydown"]) {
    dialog.addEventListener(event, interrupt, { passive: true, signal: controller.signal });
  }
  return {
    paint(camera: Camera, delta: number) {
      if (interrupted || !dialog.open || dialog.dataset.state !== "reading") return false;
      if (width !== gl.domElement.width || height !== gl.domElement.height) return false;
      const frame = Math.min(delta * 1000, POST_MOTION.maxFrameMs);
      const selected = button.hasAttribute("aria-current");
      if (mode === "wipe" && time.value === 0 && waiting < POST_MOTION.turn.wait) {
        const cover = dialog.querySelector<HTMLImageElement>("[data-post-screen] img");
        if (!selected || !cover?.complete) waiting += frame;
        else elapsed += frame;
      } else elapsed += frame;
      time.value = elapsed / POST_MOTION.turn[mode].duration;
      if (time.value >= 1) return false;
      if (time.value >= POST_MOTION.turn[mode].copy) dialog.removeAttribute("data-turning");
      uniforms.incoming.value = selected;
      if (selected) gl.copyFramebufferToTexture(current, origin);
      const clear = gl.autoClear;
      try {
        gl.autoClear = false;
        gl.render(mesh, camera);
      } finally {
        gl.autoClear = clear;
      }
      return true;
    },
    dispose() {
      controller.abort();
      dialog.classList.remove(styles.turning);
      dialog.removeAttribute("data-turning");
      uniforms.previous.value = uniforms.current.value = null;
      previous.dispose();
      current.dispose();
    },
  };
}

export function createIndexTurn(mode: TurnKind): IndexTurn {
  let pending: Selection | undefined;
  let page: ReturnType<typeof plate>;
  let mesh: ReturnType<typeof createOverlay> | undefined;
  let timer: number | undefined;
  function cancel() {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    pending = undefined;
    page?.dispose();
    page = undefined;
  }
  return {
    select(button, change) {
      const dialog = button.closest("dialog")!;
      if (!dialog.hasAttribute("data-live") || dialog.dataset.state !== "reading" || matchMedia("(prefers-reduced-motion: reduce)").matches) {
        cancel();
        change();
        return;
      }
      clearTimeout(timer);
      pending = { dialog, button, change };
      timer = window.setTimeout(() => {
        cancel();
        if (dialog.open && dialog.dataset.state === "reading") change();
      }, POST_MOTION.turn.wait);
    },
    render(gl, camera, delta) {
      if (!mesh) {
        mesh = createOverlay(mode);
        gl.compile(mesh, camera);
      }
      if (page && !page.paint(camera, delta)) {
        page.dispose();
        page = undefined;
      }
      if (!pending) return;
      const request = pending;
      cancel();
      if (!request.dialog.open || request.dialog.dataset.state !== "reading") return;
      page = plate(gl, request, mode, mesh);
      if (mode === "roll") page?.paint(camera, POST_MOTION.turn.roll.launch / 1000);
      request.change();
    },
    cancel() {
      cancel();
      mesh?.geometry.dispose();
      mesh?.material.dispose();
      mesh = undefined;
    },
  };
}
