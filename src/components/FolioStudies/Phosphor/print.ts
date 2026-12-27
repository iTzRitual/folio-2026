import { SWEEP_GLSL } from "@/lib/themeSweep";

export const vertex = `
varying vec3 vNormalView;
varying vec3 vModel;
varying vec2 vScreen;

void main() {
  vec4 origin = modelViewMatrix[3];
  vec4 v = modelViewMatrix * vec4(position,1.);
  vec4 projected = projectionMatrix * vec4(v.xy,origin.z,1.);
  projected.z -= (v.z-origin.z) * .00045;
  gl_Position = projected;
  vScreen = projected.xy / projected.w * .5 + .5;
  vNormalView = normalMatrix * normal;
  vModel = (v.xyz - origin.xyz) / length(modelViewMatrix[0].xyz);
}
`;

export const fragment = SWEEP_GLSL + `
varying vec3 vNormalView;
varying vec3 vModel;
varying vec2 vScreen;
uniform sampler2D uA;
uniform sampler2D uB;
uniform float uMix;
uniform float uAlpha;
uniform float uReach;
uniform float uScan;
uniform float uSweep;
uniform float uScroll;
uniform vec2 uSpot;
uniform vec2 uTitle;
uniform vec2 uResolution;
uniform float uPitch;
uniform float uHeight;
uniform float uCenter;

float filament(float d, float radius) {
  return 1. - smoothstep(0.,radius,abs(d));
}
float cells(vec2 samplePoint, float tone) {
  vec2 cell = fract(samplePoint) - .5;
  float aa = clamp(fwidth(samplePoint.x) * .44,.036,.28);
  float spot = mix(.027,.668,pow(tone,.68));
  return 1. - smoothstep(spot-aa,spot+aa,length(cell));
}

void main() {
  vec3 bg = themeSweptColor(vScreen);
  float lightTheme = smoothstep(.08,.72,bg.r);
  vec3 p = (vModel-vec3(0.,uCenter,0.)) / uHeight;
  vec3 n = normalize(vNormalView);
  vec3 l = normalize(vec3(-.6,.68,.28) + vec3(uSpot*.57,0.));
  vec3 bounce = normalize(vec3(.82,.31,-.34));
  float rim = pow(1. - clamp(n.z,0.,1.),2.7);
  float key = max(0.,dot(n,l));
  float edge = max(0.,dot(n,bounce));
  float crown = smoothstep(-.44,.17,p.y);
  float socket = smoothstep(-.14,.36,p.z);
  float gleam = pow(max(0.,dot(n,normalize(vec3(.18,.24,1.)+l))),18.);
  float plane = smoothstep(-.06,.08,n.y+.18);
  float ink = (.038 + .795 * key + .66*edge*edge + .145*gleam)
     * (.27+.73*socket) + rim * (.24+.24*crown) + plane*.04;
  float line = p.y - p.x*.19 - uScan + (.039+.13*uReach)*p.z + n.y*.011;
  float depth = smoothstep(-.19,.28,p.z);
  float veil = filament(line,.18+.114*uReach);
  float flash = filament(line+.031,.014) + filament(line-.056,.005)*.75;
  float relief = .51+.49*smoothstep(.04,.275,ink);
  float light = veil*(.35+.65*depth)*relief;
  vec2 uv = vec2(p.x*1.14, p.y*1.82) + .5;
  uv.y += (.5-uv.y)*.45 - uScan*.64;
  uv += n.xy * (.06-.034*uReach);
  uv = clamp(uv,.001,.999);
  vec3 art = mix(texture2D(uA,uv).rgb,texture2D(uB,uv).rgb,uMix);
  float weight = dot(art,vec3(.2126,.7152,.0722));
  float image = light * (.22 + .58*uReach);
  float value = mix(ink,.68*ink+.62*sqrt(weight),image);
  float lamp = smoothstep(.58,.93,n.x * .96 + n.y*.07);
  value += .105*light + .077*flash + .083*lamp;
  vec2 lattice = (vScreen-.5)*uResolution/uPitch;
  float decay = clamp(.5 - p.y + p.x*.28,0.,1.);
  float grain = fract(sin(dot(floor(lattice),vec2(12.123,48.512))) * 1817.45);
  float reveal = smoothstep(decay-.098,decay+.13,uSweep+grain*.087);
  float fade = 1.-smoothstep(decay-.08,decay+.2,uScroll+grain*.137);
  float clearance = abs(vScreen.y - uTitle.x) / uTitle.y;
  float underName = .12 + .88 * smoothstep(.26,.9,clearance);
  float alive = reveal*fade*uAlpha*underName;
  vec3 cool = mix(vec3(.362,.579,.958),vec3(.977,.982,1.),smoothstep(.08,.82,value));
  vec3 silver = mix(cool,vec3(.432,.728,1.),edge*.56);
  vec3 warm = mix(silver,vec3(.99,.78,.62),.65*gleam);
  vec3 beam = mix(vec3(.18,.458,.99),art*1.55,.29+.64*uReach);
  vec3 pigment = mix(warm,beam,light*.87) + light*art*(.18+.25*uReach);
  vec3 navy = mix(vec3(.008,.015,.032),vec3(.113,.176,.318),value);
  pigment = mix(pigment,mix(navy,beam*.7,light*.87),lightTheme);
  float inkPlate = .91 - .72 * smoothstep(.032,.825,value);
  inkPlate += rim * .22;
  float strength = clamp(mix(value,inkPlate,lightTheme) * alive,0.,1.);
  float film = cells(lattice,strength);
  float shade = mix(.045,.22,lightTheme);
  float opacity = mix(shade,1.,film) * smoothstep(0.,.23,strength) * alive;
  vec3 color = mix(bg,pigment,opacity);
  color += (.063*light*beam + .03*rim*cool + .23*max(0.,value-.82)*warm)*alive*(1.-lightTheme);
  gl_FragColor = vec4(color,1.);
  #include <colorspace_fragment>
}
`;
