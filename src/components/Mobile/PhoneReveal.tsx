"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useContext, useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";
import { CONFIG } from "@/config/constants";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { portraitDesk } from "@/lib/mobileComposition";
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
varying vec2 vUv;
void main(){
  vec2 halfSize = .5 * vec2(${phone.DISPLAY_WIDTH}.,${phone.DISPLAY_HEIGHT}.);
  vec2 p = (vUv-.5) * 2. * halfSize;
  float radius = 9.3*smoothstep(0.,.24,edge);
  vec2 q = abs(p)-halfSize+radius;
  if (length(max(q,0.)) > radius) discard;
  vec2 uv = (vUv-.5)*max(vec2(1.),vec2(ratio,1./ratio))+.5;
  if (logoZoom > 0.) uv = (uv - .5) * logoZoom + .5;
  else uv.y += smoothstep(0.,.47,edge)*(.5-.44*max(1.,1./ratio));
  vec3 color = texture2D(page,clamp(uv,vec2(.001),vec2(.999))).rgb;
  vec2 occlusion = (p-vec2(36.,-7.))/vec2(12.,17.);
  color *= 1.-.56*edge*exp(-dot(occlusion,occlusion));
  float reflection = smoothstep(.3,1.,vUv.y-.29*vUv.x+tilt);
  color += edge * (.003 + .035 * reflection) * vec3(.82,.92,1.);
  float sensor = length(vec2(max(abs(p.x)-6.8,0.),p.y-69.7))-2.3;
  color = mix(color,vec3(.002,.003,.006),smoothstep(.15,.83,edge)*(1.-smoothstep(-.17,.17,sensor)));
  float lens = length(p-vec2(6.7,69.65));
  color += vec3(.026,.043,.090)*edge*(1.-smoothstep(.55,1.35,lens));
  float home = length(vec2(max(abs(p.x)-11.2,0.),p.y+72.35));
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

function gripMaterial() {
  return new THREE.ShaderMaterial({
    vertexColors: true,
    toneMapped: false,
    vertexShader: `
      #include <morphtarget_pars_vertex>
      varying vec3 vNormal, vTint, vEye;
      void main(){
        #include <begin_vertex>
        #include <morphtarget_vertex>
        vec4 mv = modelViewMatrix * vec4(transformed,1.);
        vNormal=normalMatrix*normal;
        vEye=-mv.xyz;
        vTint=color.rgb;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      varying vec3 vNormal, vTint, vEye;
      void main(){
        vec3 n=normalize(vNormal);
        vec3 eye=normalize(vEye);
        vec3 key=normalize(vec3(-.72,.87,.72));
        vec3 rim=normalize(vec3(.74,.52,-.65));
        float scatter=clamp(.65*dot(key,n)+.37,0.,1.);
        float fill=max(dot(rim,n),0.);
        float bounce=max(dot(n,vec3(-.73,-.51,-.45)),0.);
        float shine=pow(max(0.,dot(n,normalize(key+eye))),19.);
        vec3 color=vTint*(vec3(.39,.30,.32) + scatter*vec3(.88,.9,.95)
            + fill*vec3(.94,1.12,1.42) + bounce*vec3(.81,.48,.23));
        color+=shine*.022;
        color+=pow(1.-clamp(dot(n,eye),0.,1.),3.)*vec3(.065,.037,.019);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });
}

function shell(w: number, h: number, r: number) {
  const a = w / 2,
    b = h / 2;
  const shape = new THREE.Shape();
  shape.moveTo(a - r, b);
  shape.lineTo(-a + r, b);
  shape.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI);
  shape.lineTo(-a, -b + r);
  shape.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5);
  shape.lineTo(a - r, -b);
  shape.absarc(a - r, -b + r, r, Math.PI * 1.5, Math.PI * 2);
  shape.lineTo(a, b - r);
  shape.absarc(a - r, b - r, r, 0, Math.PI / 2);
  return shape;
}

function Device() {
  const edge = useMemo(() => shell(73.5, 153.5, 11.4), []);
  const glass = useMemo(() => shell(73.3, 153.3, 11.4), []);
  return (
    <>
      <mesh position-z={-8.5} raycast={ignore}>
        <extrudeGeometry
          args={[edge, { depth: 7.3, bevelSegments: 4, bevelSize: 0.8, bevelThickness: 0.92, curveSegments: 12 }]}
        />
        <meshStandardMaterial color="#989998" metalness={0.94} roughness={0.29} envMapIntensity={0.85} />
      </mesh>
      <mesh position-z={-0.19} raycast={ignore}>
        <shapeGeometry args={[glass, 16]} />
        <meshStandardMaterial color="#08090c" metalness={0.3} roughness={0.3} envMapIntensity={0.12} />
      </mesh>
      {[
        [1, 22, 18],
        [-1, 27, 11],
        [-1, 12, 11],
        [-1, 44, 6],
      ].map(([side, y, h]) => (
        <mesh key={y} position={[37.6 * side, y, -4.5]} raycast={ignore}>
          <boxGeometry args={[1.15, h, 2.7]} />
          <meshStandardMaterial color="#929593" metalness={0.82} roughness={0.31} />
        </mesh>
      ))}
    </>
  );
}

export function PhoneReveal({
  surface,
  capture,
}: {
  surface: RefObject<THREE.Group | null>;
  capture: PortfolioCapture;
}) {
  const { revealProgressRef } = useHeroTransition();
  const journey = useContext(SceneJourneyContext);
  const foreground = useRef<THREE.Group>(null);
  const device = useRef<THREE.Group>(null);
  const { scene } = useGLTF(phone.MODEL_URL);
  const grip = useMemo(() => {
    const model = scene.clone(true);
    const joints: number[][] = [];
    const material = gripMaterial();
    model.traverse((o) => {
      o.raycast = ignore;
      if (o instanceof THREE.Mesh) {
        o.material = material;
        if (o.morphTargetInfluences) joints.push(o.morphTargetInfluences);
      }
    });
    return { model, joints, material };
  }, [scene]);
  useEffect(
    () => () => {
      grip.material.dispose();
    },
    [grip],
  );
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
      uniforms: { page: { value: null }, edge: { value: 0 }, ratio: { value: 1 }, logoZoom: { value: 0 }, tilt: { value: 0 } },
    });
    return { target, background, display };
  }, []);
  const { target, background, display } = resources;
  useEffect(
    () => () => {
      target.dispose();
      background.dispose();
      display.dispose();
    },
    [target, background, display],
  );
  useFrame(({ camera, gl, scene: world, size }) => {
    const returning = journey?.phone;
    const raising = returning && returning.progress > 0;
    if (!raising && !portraitDesk(size.width, size.height)) return;
    const p = raising ? THREE.MathUtils.lerp(phone.HIDE_AT, phone.PULL_START, Math.min(1, returning.progress / .68)) : revealProgressRef.current;
    const layer = foreground.current;
    const phoneGroup = device.current;
    if (
      !layer ||
      !phoneGroup ||
      !surface.current?.visible ||
      !capture.target ||
      p < CONFIG.workstation.BROWSER_REVEAL_START ||
      p >= phone.HIDE_AT ||
      !(camera instanceof THREE.PerspectiveCamera)
    )
      return;
    const pose = phonePose(p, camera.aspect, camera.fov);
    const scale = Math.min(1, phone.BACKGROUND_HEIGHT / size.height);
    target.setSize(Math.round(size.width * scale), Math.round(size.height * scale));
    const prior = gl.getRenderTarget();
    const autoClear = gl.autoClear;
    try {
      gl.autoClear = true;
      gl.setRenderTarget(target);
      gl.render(world, camera);
    } finally {
      gl.setRenderTarget(prior);
      gl.autoClear = autoClear;
    }
    background.uniforms.pixel.value.set(5 / size.width, 5 / size.height);
    background.uniforms.focus.value = pose.focus;
    display.uniforms.page.value = raising ? returning.display ?? capture.target.texture : capture.target.texture;
    display.uniforms.logoZoom.value = raising
      ? THREE.MathUtils.lerp(1, .32 / .14 * Math.max(1, camera.aspect), THREE.MathUtils.smoothstep(returning.progress, .45, .66))
      : 0;
    display.uniforms.edge.value = pose.show;
    display.uniforms.ratio.value = raising ? 1 : phone.DISPLAY_WIDTH / (phone.DISPLAY_HEIGHT * camera.aspect);
    display.uniforms.tilt.value = pose.pitch * 0.5 + pose.roll;
    layer.position.copy(camera.position);
    layer.quaternion.copy(camera.quaternion);
    phoneGroup.position.set(pose.x, pose.y, -pose.distance);
    phoneGroup.rotation.set(pose.pitch, pose.yaw, pose.roll, "ZXY");
    for (const joint of grip.joints) joint[0] = 1 - pose.show * 0.82;
    layer.visible = true;
    surface.current.visible = false;
  }, 0.85);
  useFrame(() => {
    if (!foreground.current?.visible || !surface.current) return;
    foreground.current.visible = false;
    surface.current.visible = true;
  }, 1.1);
  return (
    <group ref={foreground} visible={false} scale={phone.SCALE}>
      <mesh frustumCulled={false} material={background} renderOrder={-1000} raycast={ignore}>
        <planeGeometry args={[2, 2]} />
      </mesh>
      <hemisphereLight intensity={1.04} color="#ffe3d4" groundColor="#a4adc2" />
      <pointLight position={[-135, 140, -52]} intensity={184} color="#fff4e5" />
      <pointLight position={[150, 90, -300]} intensity={99} color="#b4d2ff" />
      <pointLight position={[-125, -90, -260]} intensity={130} color="#ffab61" />
      <group ref={device}>
        <Device />
        <primitive object={grip.model} />
        <mesh material={display} raycast={ignore}>
          <planeGeometry args={[phone.DISPLAY_WIDTH, phone.DISPLAY_HEIGHT]} />
        </mesh>
      </group>
    </group>
  );
}
