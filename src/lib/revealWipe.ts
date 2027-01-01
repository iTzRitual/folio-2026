import gsap from "gsap";

const ease = gsap.parseEase("power4.inOut");
const cover = gsap.parseEase("power2.inOut");
const clear = gsap.parseEase("power2.in");

export function wipePhase(elapsed: number, write: number, erase: number) {
  return elapsed < write ? Math.max(0, elapsed / write) : Math.min(2, 1 + (elapsed - write) / erase);
}

export function wipeScale(phase: number, brisk: boolean) {
  const curve = brisk ? (phase < 1 ? cover : clear) : ease;
  return curve(phase < 1 ? phase : 2 - phase);
}
