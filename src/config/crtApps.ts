export const CRT_APPS = {
  width: 1040,
  height: 644,
  titleBar: 68,
  radius: 32,
  margin: .045,
  traffic: { x: 32, y: 34, pitch: 28, radius: 9, hitRadius: 19 },
  mail: { subjectLength: 160, bodyLength: 1600, blinkMs: 530 },
  reader: { exitRate: 2.4, previewMs: 300, step: 58, idleMs: 160 },
  projectPager: {
    hitHeight: 85,
    desktop: { pitch: 46, width: 38, height: 24 },
    touch: { pitch: 81, width: 52, height: 32 },
    phone: { pitch: 80, width: 54, height: 34 },
  },
} as const;
