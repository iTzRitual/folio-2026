import { PASSAGE, type Edit } from "@/config/studyPassage";
import { cathode } from "./cathode";
import { backdrop, fractureLens } from "./flight";

const bend = `
  float clock = t * ${(PASSAGE.openingSeconds.eject / PASSAGE.openingSeconds.fracture).toFixed(5)};
  float pull = smoothstep(.025,.56,clock);
  wave = (1. - exp2(-9. * clock)) * (1. - pull);
  float arc;
  float side = smoothstep(-.13,.13,p.x) * 2. - 1.;
  vec2 page = anchor + refractTitle(p,clock,side,tension,wave,pull,arc) / metric;
  vec2 fringe = direction * wave * (.017 * arc + .0051 + .0021 * radius);
`;

const broad = `
  float flank = dot(p,vec2(.31,.95));
  float bend = wave * (.126 * sin(flank * 10.1 - t * 1.6) + .133 * sign(p.x) * p.y);
  float arc = band(abs(flank) + .16 * radius - t * 1.88,.097);
  vec2 axis = p * mat2(cos(bend),sin(bend),-sin(bend),cos(bend));
  float run = 1. + tension - wave * (.18 * radius + .068 * arc + .18 * smoothstep(.031,.28,t));
  vec2 page = anchor + axis / metric * run;
  vec2 fringe = direction * wave * (.017 * arc + .0033 + .0021 * radius);
`;

const fine = `
  float side = sign(p.x - .28 * p.y);
  float line = p.y + p.x * .21;
  float sheet = sin(17. * line + .18) * .007 + cos(27. * line + .29) * .009;
  float cut = abs(p.x - .25 * p.y) + abs(line * .67);
  float grip = wave * band(cut - (.054 + 1.4 * t),.23);
  float hinge = side * (.14 * wave + .22 * grip + .17 * wave * smoothstep(.04,.31,t));
  vec2 drag = p * tension - vec2(hinge, -.18 * hinge + grip * (sheet + line * .61));
  vec2 page = point + drag / metric;
  page.x = uLens.x + side * max(0., (page.x - uLens.x) * side);
  vec2 fringe = vec2(side, line) * (.022 * grip + .006 * wave * radius);
`;

export function signalScene(small: boolean, edit?: Edit) {
  const eject = edit === "eject";
  const grip = small && !eject ? ".077,.21" : ".054,.31";
  return backdrop + (eject ? fractureLens : "") + cathode(edit) + `
vec3 collapse(float t) {
  if (t == 0.) return holdFrame(${grip});
  float fold = shutdown(t);
  float pinch = retract(t);
  if (fold >= 1.) return vec3(0.);
  vec2 metric = uSize / uSize.y;
  vec2 center = mix(vec2(.5),displayCenter(),fold);
  vec2 q = vUv - center;
  float x = q.x * metric.x;
  float wave = (1. - exp2(-${small ? "19." : "11."} * t)) * (1. - fold);
  float kick = sin(fold * 3.141593);
  float strain = mix(1.,.0035,fold);
  float ordinate = q.y + (x * x - .082) * .044 * kick * smoothstep(.08,.38,abs(x));
  float phase = q.y * uSize.y * 2.0943951;
  float pulse = .5 + .5 * cos(phase);
  float flick = fract(sin(floor(q.y * uSize.y / 3.)) * 342.5835);
  float row = kick * (.022 * sin(phase * .027 + 15.) + .006 * (flick - .5));
  vec2 scan = vec2(q.x + row,ordinate / strain);
  scan.x *= 1. + .43 * kick * scan.y * scan.y + .032 * fold;
  scan.x /= mix(1.,max(.14,uDisplay.z),pinch);
  vec2 point = .5 + scan;
  vec2 anchor = uLens.xy + uLens.z * uImpact * .68 / metric;
  vec2 p = (point - anchor) * metric;
  float radius = max(.001, length(p));
  vec2 direction = p / radius;
  float tension = smoothstep(.0,1.,uHold) * ${small && !eject ? ".077 * band(radius,.21)" : ".054 * band(radius,.31)"} * exp2(-11. * t);
  ${eject ? bend : small ? fine : broad}
  vec2 shift = kick * vec2(.011, .0028);
  float inside = 1. - smoothstep(.447,.54,abs(scan.y));
  float gate = mix(1.,inside,smoothstep(.18,.32,t));
  ${eject ? "gate *= 1. - smoothstep(.027,.165,t) * smoothstep(.292,.415,abs(scan.y));" : ""}
  if (gate < .001) return vec3(0.);
  vec3 hero = litScreen(page,fringe / metric + shift,direction,2. * wave,wave * .042 * radius);
  vec3 echo = texture2D(inputBuffer,.5 + scan * vec2(.983,.74)).rgb;
  vec3 base = texture2D(inputBuffer,vec2(.13,.25)).rgb;
  hero += vec3(.24,.56,1.) * max(vec3(0.),echo-base) * .23 * kick;
  hero *= 1. - .27 * kick * pulse;
  return hero * gate * (1. - smoothstep(.204,.386,t));
}

void main() {
  vec3 shade = collapse(uOpening) + kinescope(vUv, uOpening);
  gl_FragColor = vec4(mixScreen(shade),0.);
  #include <colorspace_fragment>
}
`;
}
