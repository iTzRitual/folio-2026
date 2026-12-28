import { PASSAGE, type Edit } from "@/config/studyPassage";
import { montage } from "./montage";

const { fold, contract, screen, room } = PASSAGE.raster;
const interval = ([a, b]: readonly [number, number]) => `smoothstep(${a.toFixed(3)}, ${b.toFixed(3)}, t)`;

const pool = `
  vec2 room = pos / length(metric * .52);
  float travel = length(room * vec2(.96,1.14)) - .19 * sqrt(luminance);
  float progress = mix(-.016,1.26,spill);
  float pool = smoothstep(travel - .26, travel + .27, progress) * smoothstep(0.,.14,spill);
  pool = mix(pool,1.,smoothstep(.82,1.,spill));
  float rim = band(travel - progress, .245) * fade * pool;
  vec3 outside = desk * pool;
  color += light * (.18 * rim * sqrt(luminance));
`;

const phosphor = `
  float closeup = 1. - smoothstep(.18,.506,zoom);
  float dots = .5 + .5 * sin(uSize.x * uv.x * 2.0944);
  float track = band(t-.638,.072);
  vec3 print = max(vec3(0.),cathodeLight);
  if (closeup > .0 && uRepeat.x > .0) {
    vec2 sampleUV = tube * vec2(1.022,1.076);
    vec2 picture = .5 + (sampleUV + vec2(.003,.007)) * uRepeat;
    vec3 plate = texture2D(uWallpaper,picture).rgb;
    float fit = 1. - smoothstep(.355,.454,max(abs(sampleUV.x),abs(sampleUV.y)));
    print = mix(print,plate,fit);
  }
  print = print / (.52 + 1.86 * print);
  print = mix(print,vec3(.34,.66,.97) * dot(print,vec3(.21,.72,.07)),.31);
  cathodeLight = mix(cathodeLight, print * (.99 - .26 * dots - .24 * scan),closeup);
  cathodeLight += vec3(.017,.032,.053) * track * (1.-scan);
`;

export const cathode = (edit?: Edit) => `
${edit ? montage[edit] : ""}
${edit === "eject" ? "#define ISOLATED_SCREEN" : ""}
float shutdown(float t) { return ${interval(fold)}; }
float retract(float t) { return ${interval(contract)}; }
float ignite(float t) { return ${interval(screen)}; }
float expand(float t) { return ${interval(room)}; }

vec3 kinescope(vec2 uv, float t) {
  if (t >= 1.) return texture2D(uRoom, cameraUV(uv)).rgb;
  vec2 metric = uSize / uSize.y;
  vec2 source = displayCenter();
  vec2 pos = (uv - source) * metric;
  float shortLine = retract(t);
  float sweep = ignite(t);
  float spill = expand(t);
  vec2 span = max(uDisplay.zw,vec2(.01));
  float zoom = ${edit ? "framing(t,span)" : ".835 + .165 * smoothstep(.54,.986,t)"};
  vec2 stage = source + pos * zoom / metric;
  vec2 face = (cameraUV(stage) - uDisplay.xy) / span;
  float phosphor = smoothstep(.22,.375,t) * (1. - smoothstep(.48,.624,t));
  float arc = sin(3.141593 * sweep);
  float fade = 1. - spill;
  float spread = .092 * arc + .03 * phosphor;
  vec3 light = vec3(.38, .69, 1.);
  float local = band(face.x, .69) * band(face.y, .52);
  float lead = mix(metric.x * .64, ${edit === "eject" ? ".45" : ".48"} * span.x * metric.x / zoom,shortLine);
  float end = abs(pos.x) - lead;
  float trace = 1. - smoothstep(-lead * .16, .006, end);
  float line = pos.y + .003 * (1. - shortLine) * sin(6. * pos.x) * pos.x;
  float width = .00096 + .0014 * band(t-.392,.044) + .0021 * arc;
  float hot = band(line,width) * trace;
  vec3 ray = .92 * band(line,.007) * band(end,${edit === "eject" ? ".012" : ".021"}) * light;
  ray += (2.1 * hot + trace * (.069 * band(line,.021) + .019 * band(line,.066))) * light;
  ray += .56 * hot * vec3(1.,.96,.79);
  #ifdef ISOLATED_SCREEN
    vec3 color = ray * phosphor + light * .017 * phosphor * band(pos.y,.035) * band(pos.x,lead * .94);
  #else
    vec3 color = ray * phosphor + light * (spread * local + .016 * phosphor * band(length(pos),.32));
  #endif
  if (sweep == 0.) return color;
  float scan = .5 + .5 * cos(pos.y * uSize.y * 2.0943951);
  vec2 tube = face;
  tube.x *= 1. - .078 * tube.y;
  tube.y += tube.x * .027 + dot(tube,tube) * tube.y * .017;
  #ifdef ISOLATED_SCREEN
    float shutter = abs(tube.y - .017 * sweep) - .466 * sweep + (.023 * arc + .019 * sweep) * tube.x * tube.x;
    float sides = 1. - smoothstep(.446, .466, abs(tube.x) + .016 * tube.y * tube.y);
  #else
    float shutter = abs(tube.y) - .487 * sweep + .023 * arc * tube.x * tube.x;
    float sides = 1. - smoothstep(.447, .492, abs(tube.x) + .061 * tube.y * tube.y);
  #endif
  float raster = sides * (1. - smoothstep(-.012,.013,shutter));
  float edge = band(shutter,.011) * sides * arc;
  float kick = sin(12. * face.y + t * 38.) * .005 * arc * raster;
  vec2 delay = vec2(.003 * arc + .0007 * fade, .0003 * fade);
  vec2 sampleAt = stage + vec2(kick, -face.y * span.y * (1. - sweep) * raster * .4);
  vec3 desk = photograph(sampleAt, delay * (.37 + raster));
  float luminance = dot(desk,vec3(.2126,.7152,.0722));
  float beam = .91 * arc + .44 * fade;
  vec3 cathodeLight = desk * (1. + beam * (.93 - .46 * scan));
  ${edit === "recoil" ? phosphor : ""}
  color += vec3(.68,.87,1.) * edge * (.17 + luminance);
  vec2 bevel = abs(tube) - .412;
  float reach = .412 + min(0.,max(bevel.x,bevel.y)) + length(max(bevel,vec2(0.)));
  ${edit ? "vec3 outside = paperCut(uv,stage,pos,span,desk,reach,t);" : pool}
  #ifdef ISOLATED_SCREEN
  color += mix(outside, cathodeLight, raster);
  color += light * (.024 * arc * band(shutter,.036) * sides);
  #else
  color += vec3(.90,.53,.26) * .057 * arc * band(face.y+.29,.115) * band(face.x,.59);
  vec2 housing = abs(tube + vec2(0.,.028));
  float bezel = 1. - smoothstep(.49,.8, max(housing.x, housing.y * .76));
  float filament = sweep * bezel * (.24 + .63 * arc + .55 * smoothstep(.56,.74,t));
  float border = smoothstep(.495,.536,reach);
  vec3 leak = mix(vec3(1.,.61,.3),light,smoothstep(-.55,.18,face.y));
  color += mix(max(outside,desk * filament * border), cathodeLight, raster);
  color += leak * (.034 * band(reach-.48,.16) + .009 * local) * sweep * fade;
  color += light * (.006 * fade * sweep * band(length(pos),.36));
  #endif
  return color;
}
`;
