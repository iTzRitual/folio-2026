import { IMPRINT } from "@/config/studyImprint";
import { CONFIG } from "@/config/constants";
import { paperHeight, paperWidth, sheetHeight, sheetWidth } from "@/components/RecordContact/letterPose";
import { ImprintRegistration } from "./registration";
import { mobileComposition } from "@/lib/mobileComposition";

const {
  transfer, press, push, clear, enlarge, live, edge,
  stock, relief, overscan, spread, print, type, karla, fadeDelay, signature,
} = IMPRINT;
const { GRIP_Y, GRIP_INSET, GRIP_PRINT_RADIUS, GRIP_PRINT_FEATHER } = CONFIG.workstation.PAPER;
const pitch = sheetWidth * paperHeight / (sheetHeight * paperWidth);

type Interval = readonly [number, number];

interface SignatureTiming {
  first: Interval;
  last: Interval;
  rise?: Interval;
}

export function createImprint({ first, last, rise }: SignatureTiming = IMPRINT) {
  const source = `
uniform sampler2D uRoom;
uniform sampler2D uPrint;
uniform sampler2D uLetterpress;
uniform vec4 uDriftFront;
uniform vec4 uTitle;
uniform vec4 uPlate;
uniform float uProgress;

mat2 rotation(float angle) {
  return mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
}

float glyph(vec2 position, float row, float bias) {
  vec2 texel = vec2(position.x / ${type.width}., 1. - (position.y / ${type.row} + row) * .5);
  float mask = texture2D(uLetterpress, texel, bias).a;
  if (position.y < 0. || position.y > ${type.row} || position.x < 0. || position.x > ${type.width}.) return 0.;
  return mask;
}

vec3 desk(vec2 point) {
  return texture2D(uRoom, vec2(point.x / uTitle.w, 1. - point.y)).rgb;
}

vec3 pageInk(vec3 stock, vec2 page, float opacity, float release) {
  vec2 unit = page / vec2(${sheetWidth}., ${sheetHeight}.);
  vec4 ink = texture2D(uPrint, vec2(unit.x, 1. - unit.y));
  vec2 grip = unit * vec2(${paperWidth}, ${paperHeight}) - vec2(${GRIP_INSET}, ${paperHeight / 2 - GRIP_Y});
  float exposed = smoothstep(${GRIP_PRINT_RADIUS}, ${GRIP_PRINT_RADIUS + GRIP_PRINT_FEATHER}, length(grip));
  float amount = ink.a * mix(exposed, 1., release);
  float coverage = amount * opacity / max(.0001, 1. - amount * (1. - opacity));
  return pow(mix(pow(max(stock, vec3(0.)), vec3(1. / 2.2)), ink.rgb, coverage), vec3(2.2));
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  float t = uProgress;
  if (t >= ${edge[1]} || (uPlate.w < .5 && t >= ${live[1]})) {
    outputColor = inputColor;
    return;
  }
  float aspect = uTitle.w;
  float px = length(uDriftFront.zw);
  if (t <= ${transfer[0]} || px <= 0. || aspect <= 0.) {
    outputColor = texture2D(uRoom, uv);
    return;
  }

  vec2 p = vec2(uv.x * aspect, 1. - uv.y);
  float aa = 1. / resolution.y;
  bool continuation = uPlate.w > .5;
  float approach = smoothstep(${push.join(", ")}, t);
  float angle = atan(uDriftFront.w, uDriftFront.z);
  mat2 frame = rotation(angle * (1. - approach));
  float margin = ${overscan} * max(1., aspect * .7);
  float fullWidth = max(aspect, .82) + 2. * margin;
  float width = mix(${sheetWidth}. * px, fullWidth, approach);
  float scale = width / ${sheetWidth}.;
  vec2 origin = mix(uDriftFront.xy, vec2((aspect - fullWidth) * .5, -${overscan}), approach);
  float turn = smoothstep(${edge.join(", ")}, t);
  float sweep = turn * (1. - turn) * 4.;
  vec2 plane = transpose(frame) * (p - origin);
  vec2 local = plane + vec2((width + .05) * turn + ${relief.roll} * sweep * (p.y - .5), ${relief.rise} * turn);
  vec2 page = local / (scale * vec2(1., ${pitch}));
  vec2 depth = min(local, vec2(width, width * ${paperHeight / paperWidth}) - local);
  float edge = min(depth.x, depth.y);
  float cover = smoothstep(-aa, aa, edge);
  float curl = sweep * exp(-abs(width - local.x) * ${relief.falloff}.);
  vec3 room = inputColor.rgb;
  if (t < ${push[1]}) {
    vec2 sampleAt = uDriftFront.xy + rotation(angle) * plane * (px / scale);
    room = desk(sampleAt);
    float pixel = scale / px * max(aa, aspect / float(textureSize(uRoom, 0).x));
    float rim = (1. - smoothstep(pixel, 3. * pixel, abs(edge))) * smoothstep(.01, .12, approach);
    if (rim > 0.) {
      vec2 normal = depth.x < depth.y ? vec2(sign(.5 * width - local.x), 0.) : vec2(0., sign(.707 * width - local.y));
      vec2 offset = rotation(angle) * normal * (px / scale);
      vec3 outside = desk(sampleAt - offset * (edge + 1.6 * pixel));
      vec3 inside = desk(sampleAt - offset * (edge - 1.6 * pixel));
      room = mix(room, mix(outside, inside, cover), rim);
    }
    if (edge < -aa) {
      vec2 blur = vec2(.0023, .0011) * approach;
      vec2 axis = vec2(blur.y, -blur.x);
      vec3 soft = desk(sampleAt + blur) + desk(sampleAt - blur) + desk(sampleAt + axis) + desk(sampleAt - axis);
      outputColor = vec4(mix(room, soft * .25, .75 * smoothstep(-aa, 6. * pixel, -edge)), 1.);
      return;
    }
  }
  float stock = smoothstep(${stock}, ${push[1]}, t);
  vec3 paper = mix(room, vec3(.976), stock);
  float transfer = smoothstep(${transfer.join(", ")}, t);
  float shade = 1. - ${relief.shade} * curl;
  if (continuation) {
    vec3 sheet = pageInk(paper, page, transfer, stock) * shade;
    outputColor = vec4(mix(room, sheet, cover), 1.);
    return;
  }

  float press = smoothstep(${press.join(", ")}, t);
  float pass = smoothstep(-2., 2., ${signature.right + 4}. * press - 4. - page.x);
  float signature = step(page.x, ${signature.right}.) * step(page.y, ${signature.bottom}.);
  float delay = smoothstep(122., 360., page.y) * ${fadeDelay};
  float clear = smoothstep(${clear.join(", ")}, t - delay);
  float field = 1. - mix(clear, pass, signature);
  vec3 substrate = paper;
  if (t < ${push[1]}) {
    float neutral = 1. - smoothstep(.008, .041, abs(room.r - room.g));
    vec3 blank = mix(paper, vec3(.976), neutral);
    substrate = mix(blank, pageInk(paper, page, transfer, 0.), field);
  }

  float grow = smoothstep(${enlarge.join(", ")}, t);
  float cap = ${print.height / karla.height * pitch} * scale;
  vec2 start = vec2(${print.left}, ${print.top * pitch}) * scale;
  vec2 next = start + vec2(0., ${print.pitch * pitch} * scale);
  float span = min(width - 2. * margin * approach, aspect);
  float em = min(span * ${spread.width}, ${spread.limit});
  float left = .5 * (width - em * ${karla.extent});
  vec2 top = vec2(left, ${spread.center} - em - origin.y);
  vec2 bottom = top + vec2(0., em * ${spread.pitch});
  float a = smoothstep(${first.join(", ")}, t);
  float b = smoothstep(${last.join(", ")}, t);
  vec2 firstSize = mix(vec2(${print.width / karla.n} * scale, cap), vec2(em * ${spread.first}), grow);
  vec2 lastSize = mix(vec2(${print.lastWidth / karla.m} * scale, cap), vec2(em), grow);
  vec2 first = mix(start, top, grow) - firstSize * vec2(${karla.first}, ${karla.cap});
  vec2 last = mix(next, bottom, grow) - lastSize * vec2(${karla.last}, ${karla.cap});
  first = mix(first, uTitle.xy - origin, a);
  last = mix(last, uPlate.xy - origin, ${!rise ? "b" : `vec2(b, smoothstep(${rise.join(", ")}, t))`});
  firstSize = mix(firstSize, vec2(uTitle.z), a);
  lastSize = mix(lastSize, vec2(uPlate.z), b);

  vec2 signal = plane + vec2(${relief.bend}, ${relief.pinch} * (.5 - p.y)) * curl;
  float n = glyph((signal - first) / firstSize, 0., 0.);
  float m = glyph((signal - last) / lastSize, 1., 0.);
  float ink = max(n, m) * mix(pass, 1., step(1., press));
  ink += .78 * ink * (1. - ink) * (1. - grow);
  float fringe = dFdx(ink) * curl * ${relief.fringe};
  vec3 channels = clamp(ink + vec3(fringe, 0., -fringe), 0., 1.);
  vec3 printColor = mix(substrate, vec3(.021), channels) * shade;
  if (t < ${push[1]}) {
    outputColor = vec4(mix(room, printColor, cover), 1.);
    return;
  }

  vec3 base = texture2D(inputBuffer, vec2(.003)).rgb;
  vec3 pigment = base.g < .4 ? vec3(1.) : vec3(.007);
  float name = glyph((p - uTitle.xy) / uTitle.z, 0., 2.5);
  float surname = glyph((p - uPlate.xy) / uPlate.z, 1., 2.5);
  vec3 backdrop = mix(inputColor.rgb, base, smoothstep(0., .09, max(name, surname)));
  vec3 hero = mix(backdrop, pigment, channels);
  hero = mix(hero, inputColor.rgb, smoothstep(${live.join(", ")}, t));
  outputColor = vec4(mix(hero, printColor, cover), 1.);
}
`;

  return {
    source,
    Registration: ImprintRegistration,
    contactHold(width: number, height: number) {
      return mobileComposition(width, height).compact ? undefined : IMPRINT.holdViewports;
    },
  };
}

export default createImprint();
