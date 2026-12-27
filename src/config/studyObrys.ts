export const OBRYS = {
  lightPath: "/folio-studies/skull-light.bin",
  entry: { first: 1.48, repeat: .92, type: .095, ink: .62, lift: .28 },
  name: { center: .61, fit: .79, stroke: .013, minimumStroke: 1.55, outline: .005, tracking: -.03 },
  head: {
    height: .695, center: .46, offset: -.016, widthLimit: .584,
    yaw: -.635, pitch: .03, roll: -.106,
    approach: .48, turn: 1.18, exitTilt: .135, exitDrop: .06, exitZoom: .16,
    drift: .04, look: .33, nod: .14, response: 6.8, lightResponse: 12.5,
  },
  exit: { start: .05, end: .715, shade: .34, ink: .25, solid: .52, reduced: .32 },
} as const;
