"use client";

import { createContext, useContext, useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, Mesh, PlaneGeometry, Scene, ShaderMaterial, Vector4, type BufferGeometry } from "three";
import type { ProjectSurfaceProps } from "@/context/WorkPreviewContext";
import type { Flight } from "./flight";

export const FlightContext = createContext<Flight | null>(null);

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

void main() {
  followRail();
  vec2 start = gl_Position.xy / gl_Position.w;
  vec2 finish = uPageBounds.xy + vec2(uv.x, 1. - uv.y) * uPageBounds.zw;
  vec2 clip = mix(start, finish, uUnfold);
  clip.y += uBend * sin(3.14159265 * uv.x) * (.35 + uv.y);
  float w = mix(gl_Position.w, 1., uUnfold);
  gl_Position = vec4(clip * w, 0., w);
  vScreen = .5 + .5 * clip;
  vDepth = mix(vDepth, 1., uUnfold);
  vSide *= 1. - uUnfold;
  vSheet = mix(vSheet, 1., uUnfold) * uPresence;
}
`;
}

function overlay(source: Strip) {
  const scene = new Scene();
  const background = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: { paper: { value: new Color() }, wash: { value: 0 } },
    vertexShader: "void main() { gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: `
      uniform vec3 paper;
      uniform float wash;
      void main() {
        gl_FragColor = vec4(paper, wash);
        #include <colorspace_fragment>
      }`,
    depthTest: false, depthWrite: false, toneMapped: false, transparent: true,
  }));
  const material = source.material;
  const uniforms = {
    ...material.uniforms,
    uPageBounds: { value: new Vector4() },
    uUnfold: { value: 0 },
    uBend: { value: 0 },
    uPresence: { value: 1 },
    uCurlDim: { value: 0 },
  };
  const page = new Mesh(source.geometry, new ShaderMaterial({
    vertexShader: projection(material.vertexShader),
    fragmentShader: material.fragmentShader,
    defines: material.defines,
    uniforms,
    depthTest: false, depthWrite: false, toneMapped: false, transparent: true,
  }));
  page.renderOrder = 1;
  page.matrixAutoUpdate = false;
  background.frustumCulled = page.frustumCulled = false;
  scene.add(background, page);
  return {
    scene, source, material,
    sync(flight: Flight, bounds: DOMRect, width: number, height: number) {
      background.material.uniforms.paper.value.set(flight.background);
      background.material.uniforms.wash.value = flight.wash;
      page.matrix.copy(source.matrixWorld);
      page.matrixWorldNeedsUpdate = true;
      page.visible = bounds.top < height && bounds.bottom > 0 && flight.opacity > 0;
      uniforms.uPageBounds.value.set(2 * bounds.left / width - 1, 1 - 2 * bounds.top / height,
        2 * bounds.width / width, -2 * bounds.height / height);
      uniforms.uUnfold.value = flight.progress;
      uniforms.uBend.value = flight.bend;
      uniforms.uPresence.value = flight.opacity;
      uniforms.uCurlDim.value = material.uniforms.uCurlDim.value * (1 - flight.progress);
    },
    dispose() {
      material.visible = true;
      background.geometry.dispose();
      background.material.dispose();
      page.material.dispose();
    },
  };
}

export function Surface({ group, mesh, vertical }: ProjectSurfaceProps) {
  const flight = useContext(FlightContext)!;
  const layer = useRef<ReturnType<typeof overlay> | null>(null);

  useEffect(() => () => {
    layer.current?.dispose();
    layer.current = null;
    flight.available = false;
  }, [flight]);

  useFrame(({ gl, camera }) => {
    const node = group.current?.children[mesh];
    const film = (vertical ? node?.children[0] : node) as Strip | undefined;
    flight.available = !!(group.current?.visible && node?.visible && film?.material.uniforms.uPoster.value);
    if (!film) return;
    if (layer.current?.material !== film.material && (flight.available || flight.live)) {
      layer.current?.dispose();
      layer.current = overlay(film);
      gl.compile(layer.current.scene, camera);
    }
    film.material.visible = !flight.live;
  }, .75);

  useFrame(({ gl, camera, size }) => {
    const plane = layer.current;
    if (!flight.live || !plane || !flight.sheet) return;
    const rect = flight.origin ?? flight.sheet.getBoundingClientRect();
    flight.inView = rect.top < size.height && rect.bottom > 0;
    flight.sheet.toggleAttribute("data-loop", !!plane.material.uniforms.uPlay.value);
    plane.sync(flight, rect, size.width, size.height);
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
