import { OFFSET } from "@/config/studyOffset";
import { smooth, type SignatureLayout } from "../Entrance/signature";

export const exposure = { startX: 16, travelX: 32, travelY: 46 };

export const sweep = [.235, .485] as const;

const glyphs = [
  {
    path: "M5 5H172L430.5 394.5V5H590.5V676H436L165 269.5V676H5Z",
    x: 0, y: 0, bearing: .0815,
    flight: [0, .246], merge: [.315, .385], entry: OFFSET.intro.first,
  },
  {
    path: "M430.5 734H659.5L802 1077L944 734H1164V1405H1003V980.5L852.5 1342.5H749L590.5 960V1405H430.5Z",
    x: 425.5, y: 729, bearing: .0845,
    flight: [.043, .295], merge: [.37, .44], entry: OFFSET.intro.last,
  },
] as const;

const height = 1410;

export const masks = glyphs.map(({ path }) => {
  const shape = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1169 ${height}"><path d="${path}" stroke="black" stroke-width="10" stroke-linejoin="round"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(shape)}")`;
});

export function placement(mark: DOMRect, layout: SignatureLayout) {
  return glyphs.map((glyph, index) => {
    const { x: left, y: baseline, size: em } = index ? layout.last : layout.first;
    const x = left - mark.left + em * (glyph.bearing - .005 - glyph.x / 1000);
    const y = baseline - mark.top - em * (.676 + glyph.y / 1000);
    const scale = em * height / 1000 / mark.height;
    return (t: number) => {
      const travel = smooth(t, ...glyph.flight);
      const entry = Math.min(1, Math.max(0, (t - glyph.entry) / OFFSET.intro.reveal));
      const lift = em * (1 - entry) ** 4;
      const zoom = 1 + (scale - 1) * travel;
      return {
        transform: `translate3d(${x * travel}px, ${(y + lift) * travel}px, 0) scale(${zoom})`,
        opacity: String(1 - smooth(t, ...glyph.merge)),
      };
    };
  });
}
