import { MATCH, SEQUENCE } from "@/config/studySequence";
import { SWEEP_GLSL } from "@/lib/themeSweep";
import { filmSample } from "../Optic/photography";

const shared = `
uniform float uChange;
uniform float uDirection;
uniform float uEnter;
uniform vec2 uAim;
varying vec2 vUV;
varying float vHeight;
varying vec2 vCoord;
varying float vArc;
varying float vDepth;
float glow(float d,float w){
  float t=d/w;
  return exp2(-t*t);
}
`;

export const matchVertex = shared + `
void main(){
  float t=uChange*2.-1.;
  float duration=sin(3.141593*uChange);
  float sweep=(.79*t*t + .21)*t;
  float roll=(uv.y-.5);
  float b=roll*(.033+.21*abs(t)+.14*roll);
  float d=position.x*uDirection+.72*sweep+duration*b;
  float lens=glow(d,.143)*duration;
  float fold=duration*cos(roll*3.141593);
  vec2 p=position.xy;
  p.x+=uDirection*(.018*fold+.022*sin(4.5*d)*lens);
  p.y*=1.+.118*lens+.035*duration;
  p.x-=uEnter*(.27*p.x-.074);
  p.y-=(.095+.075*sin(p.x*3.2))*uEnter;
  p.y+=uAim.y*.015*(.5-p.x*p.x)+uAim.x*p.x*.009;
  vec4 world=modelMatrix*vec4(p.x*${SEQUENCE.match.aspect},p.y,0.,1.);
  vec4 eye=viewMatrix*world;
  gl_Position=projectionMatrix*vec4(eye.xyz*(1.-.084*lens),1.);
  vHeight=world.y;
  vUV=uv;
  vArc=d;
  vDepth=lens;
  vCoord=.5+.5*gl_Position.xy/gl_Position.w;
}
`;

export const matchFragment = SWEEP_GLSL + shared + `
uniform sampler2D uVideo;
uniform sampler2D uPrint;
uniform sampler2D uOut;
uniform sampler2D uIn;
uniform vec4 uPointA;
uniform vec4 uPointB;
uniform float uLive;
uniform float uCurlFoldY;
uniform float uCurlFadeEndRise;
uniform float uCurlDim;
${filmSample}

vec2 transformAt(vec2 uv,vec4 target,float amount){
  vec2 pivot=target.xy;
  pivot.y=1.-pivot.y;
  vec2 k=mix(vec2(1.),target.zw,amount);
  vec2 origin=mix(vec2(.5),pivot,amount);
  return origin+k*(uv-.5);
}

vec3 photo(sampler2D image, vec2 st, vec2 delta) {
  vec2 uv=1.-abs(1.-abs(st));
  vec3 c=texture2D(image,uv).rgb;
  if(length(delta)>.00025) {
    c.r=texture2D(image,uv+delta).r;
    c.b=texture2D(image,uv-delta).b;
  }
  return sRGBTransferOETF(vec4(c,1.)).rgb;
}

void main(){
  vec2 p=vUV-.5;
  float radius=${MATCH.radius};
  vec2 corner=(abs(p)-.5)*vec2(${SEQUENCE.match.aspect},1.)+radius;
  float edge=radius-length(max(corner,vec2(0.)))-min(0.,max(corner.x,corner.y));
  float px=max(fwidth(edge),.0004);
  float rise=(vHeight-uCurlFoldY)/uCurlFadeEndRise;
  float alpha=smoothstep(0.,px,edge)*(1.-smoothstep(-.06,.68,rise))*(1.-uCurlDim);
  alpha*=1.-smoothstep(.15,.83,uEnter);
  if(alpha<.001) discard;
  float t=uChange;
  float d=vArc;
  float inner=smoothstep(.04,.44,t)*(1.-smoothstep(.56,.96,t));
  float envelope=sin(3.141593*t);
  float spring=glow(d,.089)*envelope;
  float strength=glow(d,.028)*envelope;
  float fringe=1.-.52*inner;
  float refract=uDirection*(.068*d/.12*vDepth+.002*strength);
  vec2 ripple=vec2(refract,.116*p.y*vDepth)*fringe+p*uEnter*.076;
  vec2 uv=vUV-ripple;
  uv-=uAim*${MATCH.swing}*(.22+vDepth)*(.25-p*p);
  vec2 shift=vec2(.0046*spring+.009*strength,.0035*vDepth*p.y)*fringe;
  vec2 a=transformAt(uv,uPointA,inner);
  vec2 b=transformAt(uv,uPointB,inner);
  vec3 rgb=vec3(0.);
  if(t<.262){
    vec2 resolution=max(fwidth(a),vec2(.0001));
    rgb=frame(uVideo,uPrint,uLive,clamp(a,0.,1.),shift,resolution);
  }
  if(t>.0){
    float ridge = p.x*uDirection + .056*sin(4.8*p.y) + (t-.118)*5.92;
    float approach=smoothstep(-.075,.055,ridge);
    if(approach>.0)rgb=mix(rgb,photo(uOut,a,shift),approach);
    float wipe=smoothstep(-.012,.011,d);
    rgb=mix(rgb,photo(uIn,b,shift),wipe);
    vec3 caustic=vec3(glow(d+.003,.005),glow(d-.005,.0046),glow(d-.011,.0056));
    float spec=glow(d-.004,.0018+px*.26);
    vec3 tint=mix(vec3(.94,.54,.35),vec3(.39,.66,.97),smoothstep(-.4,.15,p.y));
    float glint=glow(d+.049,.014);
    float day=smoothstep(.08,.72,themeSweptColor(vCoord).r);
    rgb*=1.-.13*spring-.21*glow(d+.024,.012)*envelope;
    rgb+=envelope*(caustic*.33+spec*.32+.09*glint*tint)*(.99-.16*day);
    rgb+=vDepth*.075*tint;
  }
  float rim=glow(edge-.0018,.0012+px*.22);
  rgb+=rim*(.06+.36*spring+.18*glow(p.x-uAim.x*.5,.1));
  gl_FragColor=sRGBTransferEOTF(vec4(min(rgb,vec3(1.)),alpha));
  #include <colorspace_fragment>
}
`;
