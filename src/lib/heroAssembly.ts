import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";

const C = CONFIG.heroAssembly;

export function heroAssemblyAt(progress: number, reducedMotion = false, portrait = false) {
  const p = MathUtils.clamp(progress, 0, 1);
  const background = MathUtils.smoothstep(p, C.BACKGROUND_START, C.BACKGROUND_END);
  const fade = MathUtils.smoothstep(p, C.FADE_START, C.FADE_END);
  const acceleration = MathUtils.clamp((p - C.ORBIT_ACCEL_START) / (1 - C.ORBIT_ACCEL_START), 0, 1);
  return {
    unfold: reducedMotion ? 0 : MathUtils.smoothstep(p, C.UNFOLD_START, C.UNFOLD_END),
    scatter: reducedMotion || p >= CONFIG.model.DETAILS_POPUP_START ? 0 : MathUtils.smoothstep(p, C.SCATTER_START, C.SCATTER_END),
    opacity: 1 - fade,
    orbitLift: portrait && !reducedMotion ? C.PORTRAIT_LIFT * MathUtils.smoothstep(p, C.PORTRAIT_LIFT_START, C.PORTRAIT_FADE_END) : 0,
    orbitOpacity: 1 - (portrait
      ? MathUtils.smoothstep(p, C.PORTRAIT_FADE_START, C.PORTRAIT_FADE_END)
      : MathUtils.smoothstep(p, C.ORBIT_FADE_START, C.ORBIT_FADE_END)),
    orbitExpansion: reducedMotion ? 0 : MathUtils.smoothstep(p, C.ORBIT_EXPAND_START, C.ORBIT_EXPAND_END),
    dissolve: fade,
    background,
    scale: reducedMotion ? 1 : MathUtils.lerp(1, C.EXIT_SCALE, background),
    collisions: p === 0 && !reducedMotion,
    rise: reducedMotion ? 0 : p * C.UP_TRAVEL + MathUtils.smoothstep(p, C.EXIT_RISE_START, C.FADE_END) * C.EXIT_RISE,
    spin: reducedMotion ? 0 : (Math.sign(CONFIG.projectOrbit.SPEED) || -1) * Math.PI * 2 * (C.SPIN_TURNS * p + C.ORBIT_ACCEL_TURNS * acceleration ** 2),
  };
}

export function orbitRibbonPoint(angle: number, curvature: number) {
  if (curvature < 0.0001) return { x: angle, z: 1 };
  return { x: Math.sin(angle * curvature) / curvature, z: 1 - 2 * Math.sin(angle * curvature / 2) ** 2 / curvature };
}

export function orbitRibbonCoordinates(x: number, z: number, curvature: number) {
  if (curvature < 0.0001) return { angle: x, depth: z - 1 };
  const curvedX = x * curvature;
  const curvedZ = 1 + (z - 1) * curvature;
  return { angle: Math.atan2(curvedX, curvedZ) / curvature, depth: (Math.hypot(curvedX, curvedZ) - 1) / curvature };
}
