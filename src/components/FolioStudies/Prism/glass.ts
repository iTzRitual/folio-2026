import { radiance } from "../environment";
import { SWEEP_GLSL } from "@/lib/themeSweep";

export const vertexShader = `
varying vec2 vUv;
varying vec2 vScreen;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  vScreen = gl_Position.xy / gl_Position.w * .5 + .5;
}
`;

export const fragmentShader = SWEEP_GLSL + `
uniform sampler2D uFront;
uniform sampler2D uBack;
uniform sampler2D uTitle;
uniform sampler2D uEnvironment;
uniform float uPageTop;
uniform vec3 uInk;
uniform vec4 uLetterBox;
uniform vec2 uLight;
uniform float uCut;
uniform float uPresence;
uniform float uBloom;
uniform float uFlash;
varying vec2 vUv;
varying vec2 vScreen;

float square(float x) { return x * x; }

float gaussian(vec2 p) { return exp(-dot(p, p)); }

float panel(vec2 p, vec2 extent, float softness) {
  vec2 d = abs(p) - extent;
  return 1. - smoothstep(-softness, softness, max(d.x, d.y));
}

${radiance}

vec3 studio(vec3 r, float key) {
  vec2 a = r.xy - uLight;
  vec2 b = mat2(.943, -.332, .332, .943) * a;
  float dome = smoothstep(.08, .97, r.y);
  float soft = panel(b - vec2(-.24, .72), vec2(.64, .16), .085);
  float slit = panel(b - vec2(-.24, .56), vec2(.48, .015), .012);
  float side = panel(a - vec2(.79, .04), vec2(.046, .54), .031);
  float edge = panel(a - vec2(-.88, .04), vec2(.07, .7), .065);
  float ribbon = gaussian((b - vec2(.12, -.77)) / vec2(.46, .05));
  float point = gaussian((b - vec2(key, .61)) / vec2(.15, .12));
  vec3 cold = vec3(.50, .74, 1.);
  vec3 warm = vec3(1., .72, .46);
  vec3 top = vec3(.83, .91, 1.) * (dome * .56 + soft * 2.8 + slit * 5. + point * 12.);
  vec3 strips = cold * (edge * 5.2 + ribbon * 1.6) + warm * side * 4.2;
  return top * (.34 + .66 * smoothstep(-.4,.15,r.z)) + strips + environment(r) * .58;
}

vec3 spectrum(float t) {
  return .54 + .46 * cos(vec3(0., 2.05, 4.1) + t);
}

float glyph(vec2 xy) {
  vec2 at = xy * uLetterBox.zw + uLetterBox.xy;
  vec2 extent = abs(at - .5);
  float mask = 1. - smoothstep(.47, .5, max(extent.x, extent.y));
  return texture2D(uTitle, at).a * mask;
}

vec3 typeLight(vec2 p, vec2 ray, vec2 delta) {
  return vec3(glyph(p + ray - delta), glyph(p + ray), glyph(p + ray + delta));
}

void main() {
  vec2 p = vUv - .5;
  vec3 paper = themeSweptColor(vScreen);
  float light = smoothstep(.02, .72, paper.r);
  float key = -.37 + uFlash * .72;
  vec2 axis = vec2(-.3826834, .9238795);
  vec2 slide = vec2(axis.y, -axis.x);
  float layer = dot(p, axis);
  float cut = .102 + uCut * .36;
  float band = sign(layer) * step(cut, abs(layer));
  vec2 q = p - band * uCut * (slide + .72 * axis);
  float seam = abs(abs(dot(q,axis)) - .102);
  float open = smoothstep(0., .017, uCut);
  float border = 1. - smoothstep(.0001, .0037, seam);
  vec2 uv = q + .5;
  vec4 front = texture2D(uFront, uv);
  float coverage = smoothstep(.01,.46,front.a);
  float gate = smoothstep(.012,.14,vScreen.y - uPageTop);
  float a = coverage * uPresence * gate;
  a *= mix(1., smoothstep(-.0008,.0008,abs(abs(layer)-cut) - uCut * .36), open);

  vec2 beam = vec2(dot(p,slide),layer);
  vec2 foot = beam - vec2(-.17,-.278);
  float spread = .012 + .051 * abs(foot.x);
  float pool = gaussian(foot / vec2(.143, .051));
  float arc = foot.y + .57 * square(foot.x) + .018;
  float blaze = gaussian(vec2(foot.x / .157, arc / spread));
  float hair = gaussian(vec2(foot.x / .125, (arc-.003) / .004));
  float halo = gaussian((p - vec2(-.03,.024)) / vec2(.31,.38));
  vec3 split = spectrum(arc * 94. - 1.8);
  float outside = 1. - smoothstep(.24,.50, length(p));
  float letter = 1. - smoothstep(.21, .58, abs(p.y * uLetterBox.w + uLetterBox.y - .5));
  float field = uBloom * outside * (1. - glyph(p)) * (1. - letter * .45) * gate;
  vec3 glow = (pool * .034 + .068 * blaze + .13 * hair) * mix(vec3(.74,.87,1.), split, .16) * (1. - .83 * open);
  vec3 shade = mix(vec3(.012,.019,.032), vec3(-.34,-.29,-.25),light) * halo;
  vec3 floorLight = max(vec3(0.), paper + shade + glow * (.91 + uFlash + .78*light));
  if (a < .001) {
    gl_FragColor = vec4(floorLight, field);
  } else {
    vec3 n = normalize(front.xyz);
    vec3 eye = normalize(vec3(-q * .62, 1.));
    float ndv = clamp(dot(eye,n),0.,1.);
    float rim = pow(1.-ndv, 3.);
    vec3 through = refract(-eye,n,.69);
    vec4 back = texture2D(uBack, uv + through.xy * .037);
    float valid = smoothstep(.04,.31,back.a);
    vec3 rear = normalize(mix(vec3(0.,0.,-1.),back.xyz,valid));
    float depth = clamp((front.a-back.a)*2.65,.0,1.) * valid;
    float critical = smoothstep(.5,.91,1.-dot(through,rear));
    vec3 bounce = reflect(through,rear);
    vec3 r = reflect(-eye,n);
    float caustic = .5+.5*cos(dot(bounce.xy,vec2(13.,6.)) + 11.*depth);
    float stress = rim + .7*critical + .23*caustic;
    vec2 shift = through.xy * (.025 + .027 * depth) - .009 * rear.xy;
    shift += band * uCut * vec2(.09, -.04);
    shift *= mix(1.,.53,letter) * (1.-.6*rim);
    vec2 dispersion = (n.xy - .4*rear.xy) * (.0011 + .0021*stress);
    vec3 ink = typeLight(p, shift, dispersion);
    vec3 echo = typeLight(p, .16*bounce.xy - .08*q, 3.*dispersion);
    vec3 tint = mix(vec3(.95,.984,1.),vec3(.39,.66,.82),depth);
    vec3 trans = mix(paper,uInk,ink) * tint;
    vec3 inner = mix(paper,uInk,echo) * tint;
    vec3 reflected = studio(r,key);
    vec3 internal = studio(bounce,-key);
    float fresnel = .053 + .76*rim;
    float extinction = smoothstep(.25, .88, 1.-ndv);
    float cavity = smoothstep(.23, .62, -n.y) * smoothstep(.015,.15, depth);
    float occlusion = clamp(extinction*.76 + .64*cavity + critical*.36 + .22*caustic,0.,1.);
    float loss = clamp(.13*depth + critical*.48 + .21*caustic,0.,.84);
    vec3 mineral = vec3(.009,.016,.028) * (depth + .23);
    vec3 glass = mix(trans, inner*.5 + mineral, loss);
    glass *= (1. - light * (.13 + .75 * occlusion));
    glass += mineral + internal * (.019 + .105*critical) * tint;
    glass += .74 * pow(max(0., dot(r, normalize(vec3(-.68,.28,.67)))), 210.) * vec3(.91,.97,1.);
    glass = mix(glass, reflected, fresnel);
    glass += spectrum(11.*r.x+9.*r.y+depth*4.) * stress * (.015 + rim*.062);
    glass += glow * (.32 + .55 * caustic);
    glass += open * (border * .74 + .14*exp(-seam*78.)) * mix(vec3(.58,.8,1.),vec3(1.,.88,.715), step(.0,band));
    vec3 clearGlass = mix(paper, uInk, ink) * mix(vec3(1.), tint, .4);
    vec3 highlights = min(glass * .16, vec3(.085));
    vec3 focused = clearGlass * .86 + highlights;
    float align = smoothstep(.002,.047,uCut);
    focused = mix(focused, mix(paper, uInk, glyph(p)), align * .82);
    glass = mix(glass, focused, letter * mix(.85,.98,align));
    float alpha = a + (1.-a)*field;
    gl_FragColor = vec4(mix(floorLight,glass,a/max(alpha,.001)), alpha);
  }
  #include <colorspace_fragment>
}
`;
