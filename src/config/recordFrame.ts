import { CONFIG } from "./constants";

export const DEFAULT_RECORD_FRAME = {
  xCm: 0,
  yCm: 0,
  zCm: 0,
  targetXCm: 0,
  targetYCm: 0,
  targetZCm: 0,
  fov: CONFIG.scene.CAMERA_FOV as number,
  roll: 0,
  paperXPercent: 0,
  paperYPercent: 0,
  paperScalePercent: 100,
  paperRoll: 0,
};

export type RecordFrame = typeof DEFAULT_RECORD_FRAME;
