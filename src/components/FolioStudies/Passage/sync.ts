import type { Transition } from "./passage";
import { optics } from "./shaders";

const fragment = optics + `
vec3 readout(vec2 uv, vec2 colorDelay) {
  return vec3(texture2D(inputBuffer, uv + colorDelay).r,
              texture2D(inputBuffer, uv).g,
              texture2D(inputBuffer, uv - colorDelay).b);
}

float field(vec2 p) {
  return 1. - smoothstep(.44, .54, max(abs(p.x), abs(p.y)));
}

vec3 phaseLock() {
  float t = uOpening;
  float press = smoothstep(0., 1., uHold);
  float snap = smoothstep(.005, .42, t);
  float collapse = smoothstep(.23,.48,t);
  float unlock = smoothstep(.41, 1., t);
  float charge = press * (1. - snap);
  vec2 metric = uSize / uSize.y;
  vec2 target = displayCenter();
  vec2 origin = mix(uLens.xy, target, snap);
  vec2 q = vUv - origin;
  float x = q.x * metric.x;
  float y = q.y;
  float local = band(x, uLens.z * 1.48);
  float scan = y / uLens.z - .64 + 1.32 * uHold;
  float bar = band(scan,.16) * charge;
  float cut = band(scan,.035) * charge;
  float phase = y * uSize.y * 2.0943951;
  float pulse = .5 + .5 * cos(phase);
  float flick = fract(sin(floor(y * uSize.y / 3.)) * 342.5835);
  float bounce = sin(snap * 3.141593);
  float focus = .33 * bar + .34 * cut + .44 * bounce;
  float compression = mix(1., .0035, snap);
  float bend = (x * x - .082) * .056 * bounce;
  float line = y + bend * smoothstep(.08,.38,abs(x));
  float delay = (.003 * pulse + .008 * flick) * focus;
  float offset = (local * (bar * .012 + cut * .045) + .023 * bounce) * sin(phase * .027 + uHold * 15.) + delay;
  vec2 coord = vec2(q.x + offset, line / compression);
  coord.x *= 1. + .43 * bounce * coord.y * coord.y + .032 * snap;
  coord.x /= mix(1.,max(.14,uDisplay.z), collapse);
  coord.y *= 1. + (.11 * focus + .18 * charge) * (x * x - .27) * local;
  coord.y *= 1. + charge * .105 * band(y,.177);
  vec2 point = uLens.xy + coord;
  float edge = mix(1.,field(point - .5),smoothstep(.0,.14,t));
  vec2 split = vec2((.008 + .022 * local) * focus, .005 * bounce);
  vec3 page = readout(point,split);
  vec3 base = texture2D(inputBuffer,vec2(.13,.25)).rgb;
  float iris = smoothstep(0., .33,t);
  float scanlines = (.076 * charge + .32 * bounce) * pulse;
  float energy = dot(page,vec3(.2126,.7152,.0722));
  vec3 color = mix(base * (1. - iris), page * (1. - .36 * iris), edge);
  vec2 lag = coord * vec2(.983,.74);
  vec3 echo = texture2D(inputBuffer,uLens.xy + lag).rgb;
  color += vec3(.24,.56,1.) * max(vec3(0.),echo-base) * field(lag) * .39 * bounce;
  color += vec3(.42,.76,1.) * local * (.35 * cut + .06 * bar);
  color *= 1. - scanlines * (1. - energy * .83);
  color *= 1. - smoothstep(.24,.41,t);
  float flare = band(t - .402,.091);
  float beam = band(y,.00125 + .0014 * flare);
  float lineWidth = mix(.62,uDisplay.z * .52,collapse);
  float end = abs(q.x) - lineWidth;
  float run = 1. - smoothstep(-.19 * lineWidth,.013,end);
  float ray = run * (beam * 2.15 + .087 * band(y,.046)) + .66 * band(end,.04) * band(y,.011);
  float wake = smoothstep(.385,.57,t);
  float surge = band(t - .55,.09);
  vec2 sweep = (vUv - target) * metric;
  float power = 1. - unlock;
  vec2 screen = sweep * (1. - .19 * power);
  float radius = length(screen);
  vec2 plate = screen / metric + target;
  vec2 face = (cameraUV(plate) - uDisplay.xy) / max(uDisplay.zw,vec2(.01));
  float cathode = 1. - smoothstep(.44,.49,max(abs(face.x),abs(face.y) / (.01 + wake)));
  vec2 drift = power * vec2(.002 + .013 * surge, .0005);
  float roll = sin(face.y * 5.2 + t * 38.);
  vec3 desk = photograph(plate + vec2(roll * .017 * surge * cathode,0.), drift * (.3 + cathode));
  float light = dot(desk, vec3(.23,.63,.14));
  float exposure = (radius + .087 - .31 * sqrt(light)) / length(metric * .54);
  float fill = smoothstep(exposure - .23,exposure + .07,unlock) * smoothstep(.46,.79,t);
  float slope = band(exposure - unlock + .054,.14) * power;
  float mask = max(cathode * wake,fill);
  desk *= 1. + power * (.27 - pulse * .32) + .92 * surge * cathode;
  desk += vec3(.71,.85,1.) * sqrt(light) * slope * .29;
  color += mask * desk;
  color += vec3(.28,.61,1.) * ray * flare;
  vec2 beamSize = screen / vec2(.37,.19);
  float bloom = band(length(beamSize),1.);
  color += vec3(.24,.49,1.) * bloom * (.105 * surge + .073 * flare);
  color += vec3(.36,.6,1.) * surge * band(sweep.y,.012) * band(sweep.x,.41) * .19;
  color += vec3(1.,.51,.19) * surge * band(face.y + .27,.19) * band(face.x,.65) * .078;
  return color;
}

void main() {
  vec3 color;
  if (uOpening >= 1.) {
    color = mix(texture2D(inputBuffer, vUv).rgb, texture2D(uRoom, cameraUV(vUv)).rgb, uOpacity);
  } else {
    color = phaseLock();
  }
  gl_FragColor = vec4(color,1.);
  #include <colorspace_fragment>
}
`;

export const sync = { style: "sync", fragment } satisfies Transition;
