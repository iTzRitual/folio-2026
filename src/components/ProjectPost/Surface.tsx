"use client";

import { createContext, useContext, useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Color, Mesh, PlaneGeometry, Scene, ShaderMaterial, Vector4, type BufferGeometry, type Camera, type WebGLRenderer } from "three";
import type { ProjectSurfaceProps } from "@/context/WorkPreviewContext";
import { featuredRail, railModes } from "@/config/studyRail";
import { POST_MOTION } from "@/config/projectPost";
import { useTheme } from "@/context/ThemeContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { SWEEP_GLSL, sweepUniforms } from "@/lib/themeSweep";
import { createReadingSheet, readingMaterial } from "./readingSheet";
import { wipeMaterial } from "./lineWipe";
import { CONFIG } from "@/config/constants";
import { curlUniforms } from "@/lib/detailsCurl";
import type { Flight } from "./flight";

export const FlightContext = createContext<Flight | null>(null);

export type IndexTurn = {
  select: (button: HTMLButtonElement, change: () => void) => void;
  render: (gl: WebGLRenderer, camera: Camera, delta: number) => void;
  cancel: () => void;
};

export const IndexTurnContext = createContext<IndexTurn | null>(null);

type Strip = Mesh<BufferGeometry, ShaderMaterial>;

function projection(rail: string) {
  return `
#define main followRail
${rail}
#undef main
uniform vec4 uPageBounds;
uniform float uUnfold;
uniform float uBend;
uniform float uPresence;
uniform float uReadCurl;

void main() {
  followRail();
  vec2 start = gl_Position.xy / gl_Position.w;
  vec2 panel = position.xy * uPlate.zw + uPlate.xy;
  vec2 at = vec2(.5 + panel.x / ${railModes[featuredRail.mode].aspect}, .5 - panel.y);
  vec2 finish = uPageBounds.xy + at * uPageBounds.zw;
  vec2 clip = mix(start, finish, uUnfold);
  clip.y += uBend * sin(3.14159265 * at.x) * (1.35 - at.y);
  float w = mix(gl_Position.w, 1., uUnfold);
  float fade = 1.;
  if (uReadCurl > 0.) {
    vec2 scale = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
    vec3 sheet = vec3(clip * (cameraPosition.z - uCurlSheetZ) / scale, uCurlSheetZ);
    sheet.yz += sheetCurlOffset(sheet, fade) * uReadCurl;
    clip = sheet.xy * scale / (cameraPosition.z - sheet.z);
  }
  gl_Position = vec4(clip * w, 0., w);
  vScreen = .5 + .5 * clip;
  vDepth = mix(vDepth, 1., uUnfold);
  vSide *= 1. - uUnfold;
  vSheet = mix(vSheet, 1., uUnfold) * uPresence * mix(1., fade, uReadCurl);
}
`;
}

function overlay(sources: Strip[]) {
  const scene = new Scene();
  let paper: ReturnType<typeof createReadingSheet> | undefined;
  const background = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: { ...sweepUniforms, paper: { value: new Color() }, wash: { value: 0 } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: SWEEP_GLSL + `
      varying vec2 vUv;
      uniform vec3 paper;
      uniform float wash;
      void main() {
        gl_FragColor = vec4(uSweepActive > 0. ? themeSweptColor(vUv) : paper, wash);
        #include <colorspace_fragment>
      }`,
    depthTest: false, depthWrite: false, toneMapped: false, transparent: true,
  }));
  let material = sources[0].material;
  const uniforms = {
    uPageBounds: { value: new Vector4() },
    uUnfold: { value: 0 },
    uBend: { value: 0 },
    uPresence: { value: 1 },
    uCurlDim: { value: 0 },
    uReadCurl: { value: 0 },
    uCurlFoldY: { value: 0 },
  };
  background.frustumCulled = false;
  scene.add(background);
  function createPage(source: Strip) {
    const page = new Mesh(source.geometry, new ShaderMaterial({
      vertexShader: projection(source.material.vertexShader),
      fragmentShader: source.material.fragmentShader,
      defines: source.material.defines,
      uniforms: { ...source.material.uniforms, ...uniforms },
      depthTest: false, depthWrite: false, toneMapped: false, transparent: true,
    }));
    page.renderOrder = POST_MOTION.filmOrder;
    page.matrixAutoUpdate = false;
    page.frustumCulled = false;
    scene.add(page);
    return page;
  }
  const pages = sources.map(createPage);
  const quote = location.pathname.startsWith("/lab/case") || new URLSearchParams(location.search).get("reveal") === "quote";
  const samples = (quote ? [false, true] : [false]).map(illuminate =>
    readingMaterial(material.uniforms.uPoster.value, uniforms.uCurlFoldY, illuminate).material);
  samples.push(wipeMaterial(uniforms.uCurlFoldY));
  for (const ink of samples) {
    const sample = new Mesh(sources[0].geometry, ink);
    sample.visible = false;
    scene.add(sample);
  }
  let lastWidth = 0;
  let lastHeight = 0;
  let lastTop = 0;
  let lastStyle = "";
  let articleTop = 0;
  return {
    scene,
    get sources() { return sources; },
    get material() { return material; },
    select(next: Strip[]) {
      if (next[0].geometry !== sources[0].geometry || material.vertexShader !== next[0].material.vertexShader ||
        material.fragmentShader !== next[0].material.fragmentShader) return false;
      for (const source of sources) source.material.visible = true;
      sources = next;
      material = sources[0].material;
      for (let i = 0; i < next.length; i++) {
        if (!pages[i]) pages.push(createPage(next[i]));
        else Object.assign(pages[i].material.uniforms, next[i].material.uniforms, uniforms);
      }
      for (let i = next.length; i < pages.length; i++) pages[i].visible = false;
      lastStyle = "";
      return true;
    },
    layout(dialog: HTMLDialogElement | null, flight: Flight, width: number, height: number, unit: number) {
      if (!dialog) {
        lastStyle = "";
        return;
      }
      const style = dialog.dataset.reader ?? "E";
      const needsMark = style !== "E" && !flight.reader.mark;
      if (needsMark || lastWidth !== width || lastHeight !== height || lastTop !== flight.top || lastStyle !== style) {
        lastWidth = width;
        lastHeight = height;
        lastTop = flight.top;
        lastStyle = style;
        dialog.style.setProperty("--sheet-top", flight.top + "px");
        const slot = dialog.querySelector<HTMLElement>("[data-post-name]")!;
        if (style === "E") {
          const title = document.querySelector("[data-hero-title]:not([hidden])")?.getBoundingClientRect();
          if (title?.height) dialog.style.setProperty("--name-center", title.top + title.height / 2 + "px");
          flight.reader.mark = null;
        } else flight.reader.mark = slot.getBoundingClientRect();
        articleTop = flight.sheet!.getBoundingClientRect().top + dialog.scrollTop;
      }
      const target = (height / 2 - articleTop) * unit;
      flight.reader.fold.value = curlUniforms.uCurlFoldY.value + (target - curlUniforms.uCurlFoldY.value) * flight.progress;
    },
    print(dialog: HTMLDialogElement | null, fold: { value: number }) {
      if (!dialog) {
        paper?.dispose();
        paper = undefined;
      } else if (!paper) {
        paper = createReadingSheet(dialog, fold);
        scene.add(paper.group);
      }
      return paper;
    },
    sync(flight: Flight, bounds: DOMRect, width: number, height: number) {
      background.visible = !flight.reader.joined;
      background.material.uniforms.paper.value.set(flight.background);
      background.material.uniforms.wash.value = flight.wash;
      for (let i = 0; i < sources.length; i++) {
        const page = pages[i];
        page.matrix.copy(sources[i].matrixWorld);
        page.matrixWorldNeedsUpdate = true;
        page.visible = flight.inView && flight.opacity > 0 && !!sources[i].material.uniforms.uPoster.value;
      }
      uniforms.uPageBounds.value.set(2 * bounds.left / width - 1, 1 - 2 * bounds.top / height,
        2 * bounds.width / width, -2 * bounds.height / height);
      uniforms.uUnfold.value = flight.progress;
      uniforms.uBend.value = flight.bend;
      uniforms.uPresence.value = flight.opacity;
      uniforms.uCurlDim.value = material.uniforms.uCurlDim.value * (1 - flight.progress);
      uniforms.uReadCurl.value = paper && !flight.origin ? flight.ink : 0;
      uniforms.uCurlFoldY.value = flight.reader.joined ? flight.reader.fold.value : material.uniforms.uCurlFoldY.value;
    },
    dispose() {
      scene.removeFromParent();
      paper?.dispose();
      for (const source of sources) source.material.visible = true;
      samples.forEach(ink => ink.dispose());
      background.geometry.dispose();
      background.material.dispose();
      for (const page of pages) page.material.dispose();
    },
  };
}

export function Surface({ group, plates, vertical }: ProjectSurfaceProps) {
  const flight = useContext(FlightContext)!;
  const turn = useContext(IndexTurnContext);
  const pointer = useThree(state => state.pointer);
  const { sweep } = useTheme();
  const reduced = usePrefersReducedMotion();
  const layer = useRef<ReturnType<typeof overlay> | null>(null);

  useEffect(() => turn?.cancel, [turn, reduced]);

  useEffect(() => {
    flight.pointer = pointer;
    return () => { flight.pointer = null; };
  }, [flight, pointer]);

  useEffect(() => () => {
    layer.current?.dispose();
    layer.current = null;
    flight.reader.joined = false;
    flight.reader.prepare = null;
    flight.available = false;
  }, [flight]);

  useFrame(({ gl, camera, scene, size }, delta) => {
    flight.syncMenu();
    flight.reader.joined = false;
    const index = flight.reader.project;
    const { start, count } = plates[index];
    const first = vertical ? 0 : start;
    const node = vertical ? group.current?.children[index] : group.current?.children[first];
    const nodes = vertical ? node?.children : group.current?.children;
    const film = nodes?.[first] as Strip | undefined;
    const ready = !!film?.material.uniforms.uPoster.value;
    flight.available = ready && (flight.live || !!(group.current?.visible && node?.visible));
    flight.sheet?.toggleAttribute("data-waiting", !ready);
    if (!film || !nodes) {
      layer.current?.scene.removeFromParent();
      layer.current?.print(null, flight.reader.fold);
      return;
    }
    if (layer.current?.material !== film.material && (flight.available || flight.live)) {
      const previous = layer.current;
      const next = nodes.slice(first, first + count) as Strip[];
      if (!previous?.select(next)) {
        layer.current = overlay(next);
        flight.reader.prepare = layer.current.scene;
        gl.compile(layer.current.scene, camera);
        previous?.dispose();
      }
    }
    const plane = layer.current;
    const unit = 2 * (camera.position.z - CONFIG.scene.DETAILS_GROUP_Z) / (camera.projectionMatrix.elements[5] * size.height);
    flight.top = size.height / 2 - curlUniforms.uCurlFoldY.value / unit;
    if (reduced && flight.live && flight.variant === "D") {
      flight.live = false;
      flight.sheet?.closest("dialog")?.removeAttribute("data-live");
    }
    const dialog = flight.variant === "D" && !reduced && flight.sheet?.closest("dialog");
    const reading = dialog && (dialog.open || dialog.dataset.state === "preparing") ? dialog : null;
    if (reading?.dataset.state === "reading" && !flight.live && flight.available && plane) {
      flight.live = true;
      flight.wash = flight.progress = flight.opacity = 1;
      flight.bend = 0;
      flight.reader.progress = flight.reader.wash = 1;
      reading.setAttribute("data-live", "");
    }
    if (plane) for (const source of plane.sources) source.material.visible = !flight.live;
    const joined = !!(reading && flight.live && plane);
    if (!joined) plane?.scene.removeFromParent();
    else {
      if (plane.scene.parent !== scene) scene.add(plane.scene);
      flight.reader.joined = true;
    }
    plane?.layout(joined ? reading : null, flight, size.width, size.height, unit);
    const article = plane?.print(flight.live && (flight.ink > 0 || flight.reader.arriving) ? reading : null, flight.reader.fold);
    if (!flight.live || !plane || !flight.sheet) return;
    if (article && reading) {
      flight.background = article.sync(camera, size.width, size.height, delta, sweep.runRef.current, flight);
    }
    const rect = flight.origin ?? flight.sheet.getBoundingClientRect();
    flight.inView = rect.top < size.height && rect.bottom > 0;
    flight.sheet.toggleAttribute("data-loop", !!plane.material.uniforms.uPlay.value);
    plane.sync(flight, rect, size.width, size.height);
  }, .75);

  useFrame(({ gl, camera }, delta) => {
    if (turn) {
      if (flight.reader.joined) turn.render(gl, camera, delta);
      else turn.cancel();
    }
    const plane = layer.current;
    if (!flight.live || flight.reader.joined || !plane || !flight.sheet) return;
    const clear = gl.autoClear;
    gl.autoClear = false;
    try {
      gl.render(plane.scene, camera);
    } finally {
      gl.autoClear = clear;
    }
  }, 2);
  return null;
}
