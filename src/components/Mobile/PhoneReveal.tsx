"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";
import { CONFIG } from "@/config/constants";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { portraitDesk } from "@/lib/mobileComposition";
import { usePhoneGrip } from "../Hands/useGrip";
import { useStudioSubject } from "../Workstation/StudioRoom";
import { HEADER_LAYER } from "../Effects/HeaderExclusionEffect";
import { PhoneDevice } from "./PhoneDevice";
import { phonePose } from "@/lib/phoneReveal";
import type { PortfolioCapture } from "../Workstation/PortfolioCapture";

const phone = CONFIG.mobile.PHONE;
const ignore = () => null;
const vertexShader = `
varying vec2 vUv;
void main(){
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
}`;
const displayShader = `
uniform sampler2D page;
uniform float edge;
uniform float ratio;
uniform float tilt;
uniform float logoZoom;
uniform bool landscape;
varying vec2 vUv;
void main(){
  vec2 halfSize = .5 * vec2(${phone.DISPLAY_WIDTH}.,${phone.DISPLAY_HEIGHT}.);
  vec2 p = (vUv-.5) * 2. * halfSize;
  float radius = 9.3*smoothstep(0.,.24,edge);
  vec2 q = abs(p)-halfSize+radius;
  if (length(max(q,0.)) > radius) discard;
  vec2 coord = landscape ? vec2(vUv.y,1.-vUv.x) : vUv;
  vec2 uv = (coord-.5)*max(vec2(1.),vec2(ratio,1./ratio))+.5;
  if (logoZoom > 0.) uv = (uv - .5) * logoZoom + .5;
  else uv.y += smoothstep(0.,.47,edge)*(.5-.44*max(1.,1./ratio));
  vec3 color = texture2D(page,clamp(uv,vec2(.001),vec2(.999))).rgb;
  vec2 grip = landscape ? vec2(abs(p.y),-p.x) - vec2(76.,7.) : p - vec2(36.,-7.);
  vec2 occlusion = grip / vec2(12.,17.);
  color *= 1.-.56*edge*exp(-dot(occlusion,occlusion));
  float reflection = smoothstep(.3,1.,vUv.y-.29*vUv.x+tilt);
  color += edge * (.003 + .035 * reflection) * vec3(.82,.92,1.);
  float sensor = length(vec2(max(abs(p.x)-6.8,0.),p.y-69.7))-2.3;
  color = mix(color,vec3(.002,.003,.006),smoothstep(.15,.83,edge)*(1.-smoothstep(-.17,.17,sensor)));
  float lens = length(p-vec2(6.7,69.65));
  color += vec3(.026,.043,.090)*edge*(1.-smoothstep(.55,1.35,lens));
  vec2 bar = landscape ? vec2(p.y,halfSize.x-p.x) : vec2(p.x,halfSize.y+p.y);
  float home = length(vec2(max(abs(bar.x)-11.2,0.),bar.y-2.15));
  color = mix(color,vec3(1.-smoothstep(.1,.45,color.g)),edge*.69*(1.-smoothstep(.31,.6,home)));
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}`;
const roomShader = `
uniform sampler2D room;
uniform float focus;
uniform vec2 pixel;
varying vec2 vUv;
void main(){
  vec3 color=texture2D(room,vUv).rgb;
  vec2 ray=vec2(1.,0.);
  for (int i=0;i<16;i++){
    float r=sqrt((float(i)+.5)/16.);
    color+=texture2D(room,vUv+pixel*ray*r*focus).rgb;
    ray=mat2(-.73737,-.67549,.67549,-.73737)*ray;
  }
  color/=17.;
  color*=1.-focus*(.32+.54*dot(vUv-.5,vUv-.5));
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}`;

export function PhoneReveal({
  surface,
  capture,
  scale,
  still,
}: {
  surface?: RefObject<THREE.Group | null>;
  capture?: PortfolioCapture;
  still?: RefObject<THREE.Group | null>;
  scale: number;
}) {
  const { revealProgressRef } = useHeroTransition();
  const journey = useContext(SceneJourneyContext);
  const foreground = useRef<THREE.Group>(null);
  const landscape = useThree(({ size }) => size.width > size.height && portraitDesk(size.width, size.height));
  const upright = useRef<THREE.Group>(null);
  const sideways = useRef<THREE.Group>(null);
  const device = landscape ? sideways : upright;
  const mask = useRef(0);
  const grip = usePhoneGrip(landscape);
  useStudioSubject(foreground);
  useLayoutEffect(() => {
    foreground.current?.traverse(object => object.layers.set(phone.LAYER));
  }, [grip]);
  const resources = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1, 1);
    target.texture.colorSpace = THREE.SRGBColorSpace;
    const background = new THREE.ShaderMaterial({
      vertexShader: `varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position.xy,1.,1.);}`,
      fragmentShader: roomShader,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
      uniforms: { room: { value: target.texture }, pixel: { value: new THREE.Vector2() }, focus: { value: 1 } },
    });
    const display = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: displayShader,
      toneMapped: false,
      uniforms: { landscape: { value: false }, page: { value: null }, edge: { value: 0 }, ratio: { value: 1 }, logoZoom: { value: 0 }, tilt: { value: 0 } },
    });
    const sheet = still ? new THREE.WebGLRenderTarget(1, 1) : null;
    const lens = still ? new THREE.PerspectiveCamera(CONFIG.scene.CAMERA_FOV) : null;
    if (sheet && lens) {
      sheet.texture.colorSpace = THREE.SRGBColorSpace;
      lens.position.z = CONFIG.scene.CAMERA_REST_Z;
      lens.layers.enable(HEADER_LAYER);
    }
    return { target, background, display, sheet, lens, clear: new THREE.Color() };
  }, [still]);
  const { target, background, display, sheet, lens } = resources;
  const blank = useRef(true);
  const gl = useThree(state => state.gl);
  const size = useThree(state => state.size);
  useLayoutEffect(() => {
    const ratio = Math.min(1, phone.BACKGROUND_HEIGHT / size.height);
    target.setSize(Math.round(size.width * ratio), Math.round(size.height * ratio));
    gl.initRenderTarget(target);
    if (sheet) {
      sheet.setSize(size.width, size.height);
      gl.initRenderTarget(sheet);
    }
    blank.current = true;
  }, [gl, target, sheet, size.width, size.height]);
  useEffect(
    () => () => {
      target.dispose();
      sheet?.dispose();
      background.dispose();
      display.dispose();
    },
    [target, background, display, sheet],
  );
  useFrame(({ camera, gl, scene: world, size }) => {
    const returning = journey?.phone;
    const raising = returning && returning.progress > 0;
    if (!raising && !portraitDesk(size.width, size.height)) return;
    const p = raising ? THREE.MathUtils.lerp(phone.HIDE_AT, phone.PULL_START, Math.min(1, returning.progress / .68)) : revealProgressRef.current;
    const layer = foreground.current;
    const phoneGroup = device.current;
    const page = sheet ?? capture?.target;
    if (!layer || !phoneGroup || !page || (!still && !surface?.current?.visible) ||
      p < CONFIG.workstation.BROWSER_REVEAL_START || p >= phone.HIDE_AT || !(camera instanceof THREE.PerspectiveCamera)) {
      blank.current = true;
      return;
    }
    const pose = phonePose(p, camera.aspect, camera.fov);
    const prior = gl.getRenderTarget();
    const autoClear = gl.autoClear;
    try {
      gl.autoClear = true;
      if (!sheet || blank.current) {
        if (still?.current && sheet && lens) {
          lens.aspect = camera.aspect;
          lens.updateProjectionMatrix();
          gl.setRenderTarget(sheet);
          gl.getClearColor(resources.clear);
          const alpha = gl.getClearAlpha();
          if (world.background instanceof THREE.Color) gl.setClearColor(world.background);
          try {
            gl.render(still.current, lens);
          } finally {
            gl.setClearColor(resources.clear, alpha);
          }
        }
        gl.setRenderTarget(target);
        gl.render(world, camera);
        blank.current = false;
      }
    } finally {
      gl.setRenderTarget(prior);
      gl.autoClear = autoClear;
    }
    background.uniforms.pixel.value.set(5 / size.width, 5 / size.height);
    background.uniforms.focus.value = pose.focus;
    display.uniforms.page.value = raising ? returning.display ?? page.texture : page.texture;
    display.uniforms.logoZoom.value = raising
      ? THREE.MathUtils.lerp(1, .32 / .14 * Math.max(1, camera.aspect), THREE.MathUtils.smoothstep(returning.progress, .45, .66))
      : 0;
    display.uniforms.edge.value = pose.show;
    const wide = !raising && camera.aspect > 1;
    const aspect = phone.DISPLAY_WIDTH / phone.DISPLAY_HEIGHT;
    display.uniforms.landscape.value = wide;
    display.uniforms.ratio.value = raising ? 1 : (wide ? 1 / aspect : aspect) / camera.aspect;
    display.uniforms.tilt.value = pose.pitch * 0.5 + pose.roll + (wide ? Math.PI / 2 : 0);
    layer.position.copy(camera.position);
    layer.parent!.worldToLocal(layer.position);
    layer.quaternion.copy(camera.quaternion);
    phoneGroup.position.set(pose.x, pose.y, -pose.distance);
    phoneGroup.rotation.set(pose.pitch, pose.yaw, pose.roll, "ZXY");
    grip.hold(1 - pose.show * 0.82);
    mask.current = camera.layers.mask;
    camera.layers.set(phone.LAYER);
    layer.visible = true;
  }, 0.85);
  useFrame(({ camera }) => {
    if (!foreground.current?.visible) return;
    foreground.current.visible = false;
    camera.layers.mask = mask.current;
  }, 1.1);
  return (
    <group ref={foreground} visible={false} scale={scale * .001}>
      <mesh frustumCulled={false} material={background} renderOrder={-1000} raycast={ignore}>
        <planeGeometry args={[2, 2]} />
      </mesh>
      <group ref={device}>
        <PhoneDevice />
        <primitive object={grip.model} />
        <mesh material={display} raycast={ignore}>
          <planeGeometry args={[phone.DISPLAY_WIDTH, phone.DISPLAY_HEIGHT]} />
        </mesh>
      </group>
    </group>
  );
}
