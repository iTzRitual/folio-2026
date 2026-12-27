import { GLYPH_EM, positions } from "@/config/studyLetterforms";
import { FILM_TYPE as spec } from "@/config/studyFilmType";
import { SIGNATURE } from "@/config/studySignature";
import { mix, smooth, typeset, type SignatureLayout } from "../Entrance/signature";

const { artboard, shots, transportMs } = spec;
const { travel } = SIGNATURE;
const duration = shots.reduce((total, shot) => total + shot.duration, 0);
const finalStroke = SIGNATURE.ink * GLYPH_EM / SIGNATURE.em;

const rows = [spec.first, spec.last].map(({ bearing, right }, row) => ({
  bearing,
  width: positions[row][positions[row].length - 1] + right - bearing,
}));

const frameMs = 1000 / spec.fps;

export function frameTime(elapsed: number) {
  return Math.floor(elapsed / frameMs) * frameMs;
}

function film(time: number) {
  let ms = time % duration;
  let index = 0;
  while (ms >= shots[index].duration) {
    ms -= shots[index].duration;
    index++;
  }
  const shot = shots[index];
  const advance = shot.roll ? smooth(ms, shot.duration - transportMs, shot.duration) : 0;
  const zoom = shot.zoom + shot.push * ms / shot.duration;
  const scale = mix(zoom, shots[(index + 1) % shots.length].zoom, advance);
  return { scale, index: index + advance };
}

type Word = SignatureLayout["first"];

export function composition(layout: SignatureLayout, time: number, reveal: number) {
  const { cx, cy, height } = layout;
  const width = Math.min(cx * 2, height * artboard[0] / artboard[1]) * spec.span;
  const seam = cy + width * spec.seam;
  const weight = mix(spec.weight, finalStroke, smooth(reveal, ...spec.reduce));

  function place(target: Word, row: number, t: number) {
    const size = width / rows[row].width;
    const left = cx - width / 2 - size * rows[row].bearing;
    const baseline = row ? seam + width * spec.gap + spec.last.top * size : seam;
    const x = mix(left, target.x, t);
    const y = mix(baseline, target.y, t);
    const scale = mix(size, target.size / GLYPH_EM, t);
    return `translate(${x} ${y}) scale(${scale} ${-scale})`;
  }

  const shot = film(time);
  const wind = smooth(reveal, ...spec.wind);
  const w = width * (shot.scale + wind * spec.overscan);
  const h = w / 2;
  const shift = wind * width * spec.feed;
  return {
    first: place(layout.first, 0, smooth(reveal, ...travel.first)),
    last: place(layout.last, 1, smooth(reveal, ...travel.last)),
    weight,
    image: `translate(${cx - w / 2} ${cy - h * (.5 + shot.index) - shift}) scale(${w})`,
    gate: `translate(${cx - width / 2} ${cy - width * .25 - shift}) scale(${width})`,
    film: 1 - smooth(wind, spec.cutFade),
    paper: 1 - smooth(reveal, ...travel.paper),
    ink: 1 - smooth(reveal, ...travel.ink),
  };
}

export const initial = composition(typeset(...artboard), 0, 0);
