import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";

export function heroTextOffsets(progress: number, height: number) {
  const p = MathUtils.clamp(progress, 0, 1);
  const subtitle = 1 - (1 - p) ** CONFIG.heroLayout.SUBTITLE_PROGRESS_POWER;
  return {
    title: p * height * CONFIG.heroLayout.TITLE_Y_MULTIPLIER,
    subtitle: subtitle * height * CONFIG.heroLayout.SUBTITLE_Y_MULTIPLIER,
    hero: p * height * CONFIG.heroLayout.HERO_Y_MULTIPLIER,
  };
}

type HeroSlotLayout = { viewport: { height: number }; marginY: number; titleY: number; size: { height: number } };

export function heroModelSlot(layout: HeroSlotLayout, progress: number) {
  const { height } = layout.viewport;
  const offsets = heroTextOffsets(progress, height);
  return {
    top: (height / 2 - layout.marginY + offsets.subtitle) / height,
    bottom: (layout.titleY + offsets.title) / height,
    padding: CONFIG.heroAssembly.MODEL_GAP_PADDING_PX / layout.size.height,
  };
}

export function heroModelPlacement(layout: HeroSlotLayout, progress: number, extent: number) {
  const slot = heroModelSlot(layout, 0);
  const moving = heroModelSlot(layout, progress);
  const height = Math.max(0, slot.top - slot.bottom - slot.padding * 2);
  const fit = height * CONFIG.heroAssembly.MODEL_GAP_FILL / Math.max(extent, 0.0001);
  return { y: (moving.top + moving.bottom) / 2, scale: Math.min(1, fit) };
}

export function landscapeOrbitDrop(progress: number, aspect: number) {
  const c = CONFIG.heroAssembly;
  const phase = MathUtils.smoothstep(progress, c.LANDSCAPE_DROP_START, c.UNFOLD_END);
  const amount = MathUtils.smoothstep(aspect, c.LANDSCAPE_ASPECT_MIN, c.LANDSCAPE_ASPECT_MAX);
  return c.LANDSCAPE_DROP * amount * 4 * phase * (1 - phase);
}

export function fitHeroOrbitSlot(slot: ReturnType<typeof heroModelSlot>, cardHeight: number, expansion: number) {
  const height = Math.max(0, slot.top - slot.bottom - slot.padding * 2);
  const target = MathUtils.clamp(height * CONFIG.heroAssembly.ORBIT_GAP_FILL / Math.max(cardHeight, 0.0001), 1, CONFIG.heroAssembly.ORBIT_MAX_SCALE);
  return MathUtils.lerp(1, target, expansion);
}
