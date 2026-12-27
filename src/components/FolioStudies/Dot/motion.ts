import { DOT as d, origins } from "@/config/studyDot";
import { SIGNATURE } from "@/config/studySignature";
import { OFFSET } from "@/config/studyOffset";
import { mix, range, smooth, type SignatureLayout } from "../Entrance/signature";

const tracking = OFFSET.tracking * d.em;
export const positions = origins.map(row => row.map((x, i) => x + i * tracking));
const stops = d.supports.map(stop => ({
  ...stop,
  x: positions[1][stop.index] + stop.center,
}));
const stem = stops[stops.length - 1];
const stroke = SIGNATURE.ink * d.em / SIGNATURE.em / 2;
const arch = (t: number) => 4 * t * (1 - t);

function compression(t: number, hit: number, leave: number) {
  const phase = range(t, hit, leave);
  return phase < d.lead
    ? 1 - (1 - phase / d.lead) ** 2
    : 1 - smooth(phase, d.lead);
}

function response(t: number, hit: number, leave: number) {
  const recovery = range(t, leave, Math.min(leave + d.recovery, d.handoff.last - d.delay));
  return compression(t, hit, leave) - d.rebound * arch(recovery) * (1 - recovery);
}

function lettering(row: number, index: number, scale: number) {
  return `translate(${positions[row][index]} 0) scale(1 ${scale})`;
}

export function dotPose(layout: SignatureLayout, loading: number, elapsed: number, t: number) {
  const { first, last, width, cx } = layout;
  const left = cx - width / 2;
  const a = first.size / d.em;
  const b = last.size / d.em;
  const openA = 1 - smooth(t, ...d.closeFirst);
  const openB = 1 - smooth(t, ...d.closeLast);
  const roll = d.roll;
  const balance = Math.sin(elapsed * Math.PI * 2 / roll.periodMs);
  const loaded = smooth(loading);
  const wind = smooth(t, 0, d.anticipation);
  const push = smooth(t, d.anticipation, d.release);
  const pressure = d.preload * loaded + d.rock * balance ** 2 * (1 - wind);
  const force = (pressure + d.press * wind) * (1 - push);
  const start = roll.start + roll.travel * loaded + roll.sway * balance;
  let x = mix(start - roll.sway * wind, roll.edge, push);
  let foot = d.shoulder - force;
  let squash = force / (d.preload + d.press);
  let supportScale = foot / d.shoulder;
  let launch: number = d.release;

  for (const stop of stops) {
    if (t <= launch) break;
    const flight = range(t, launch, stop.hit);
    const contact = range(t, stop.hit, stop.leave);
    const sink = compression(t, stop.hit, stop.leave);
    const slip = stop === stem ? 0 : d.skid;
    x = mix(x, stop.x - slip, flight + d.friction * arch(flight))
      + slip * (1 - (1 - contact) ** 2);
    foot = mix(foot, stop.top, flight) + stop.arc * arch(flight) - stop.depth * sink;
    supportScale = 1 - stop.depth * sink / stop.top;
    squash = sink;
    launch = stop.leave;
  }

  const seat = range(t, stem.leave, d.handoff.last);
  foot += (d.dot.foot - stem.top) * (1 - (1 - seat) ** 3) + d.bounce * arch(seat) * (1 - seat);
  const weight = mix(d.weight, 1, smooth(t, d.release, stem.hit));
  const squeeze = 1 - squash * d.squash;
  foot += stroke * (supportScale + weight * squeeze) * (1 - seat);
  const point = `translate(${x} ${foot}) scale(${weight / squeeze} ${weight * squeeze}) translate(${-d.dot.x} ${-d.dot.foot})`;
  const letters = positions[1].map((_, i) => {
    let scale = i === 0 ? 1 - force / d.shoulder : 1;
    const support = stops.find(stop => stop.index === i);
    for (const stop of stops) {
      const distance = Math.abs(i - stop.index);
      if (distance > 1 || (distance && support)) continue;
      const delay = distance * d.delay;
      scale -= stop.depth / stop.top * (distance ? d.transfer : 1)
        * response(t - delay, stop.hit, stop.leave);
    }
    return lettering(1, i, scale);
  });
  return {
    first: `translate(${first.x - left + a * d.inset * openA} ${-a * d.lift * openA}) scale(${a} ${-a})`,
    last: `translate(${last.x - left - b * d.outset * openB} ${last.y - first.y + b * d.drop * openB}) scale(${b} ${-b})`,
    letters, point, x, foot, weight, squeeze,
  };
}
