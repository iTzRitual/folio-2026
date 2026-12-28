import { Color } from "three";
import { curlUniforms } from "@/lib/detailsCurl";

export function foldUniforms() {
  return {
    ...curlUniforms,
    uLevel: { value: 0 },
    uSweep: { value: 0 },
    uInk: { value: new Color() },
  };
}

export const foldVertex = `
varying vec2 vUV;
varying float vWorld;
void main(){
  vUV = uv;
  vec4 world = modelMatrix * vec4(position,1.);
  vWorld = world.y;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const foldFragment = `
varying vec2 vUV;
varying float vWorld;
uniform vec3 uInk;
uniform float uLevel;
uniform float uSweep;
uniform float uCurlDim;
uniform float uCurlFoldY;
uniform float uCurlFadeEndRise;

float wave(float x, float r){
  float t=x/r;
  return exp2(-t*t);
}

void main(){
  float x=vUV.x;
  float y=vUV.y-.5;
  float travel=mix(-.43,1.43,uSweep);
  float shear=(x-travel);
  float packet=wave(shear,.165);
  float envelope=packet*sin(3.141593*x);
  float open=envelope*(.7-.58*sin(shear*11.));
  float c=.29*open;
  float edge=max(.009,fwidth(y)*.53);
  float aa=wave(y-c,edge)+wave(y+c*.7,edge)*.71;
  float streak=wave(y-.18*c,.038+open*.19)*envelope;
  float glint=wave(shear-.184,.02)*uLevel;
  vec3 dispersion=vec3(wave(shear-.064,.06),wave(shear-.018,.06),wave(shear+.033,.06));
  float ink=.094+uLevel*.39+glint+envelope*.63;
  float cover=aa*ink+streak*.32;
  float rise=(vWorld-uCurlFoldY)/uCurlFadeEndRise;
  float fade=(1.-smoothstep(-.1,.38,rise))*(1.-uCurlDim);
  gl_FragColor=vec4(mix(uInk,dispersion,.86*envelope),min(1.,cover)*fade);
  #include <colorspace_fragment>
}
`;
