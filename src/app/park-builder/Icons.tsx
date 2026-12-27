import type { Piece } from "@/lib/skate/blueprint";

const paths = {
  side: "M2 19h20M4 16h6V8H4zm9 0h7V4h-7z",
  undo: "M8 5 3 10l5 5M3 10h11a6 6 0 0 1 0 12h-2",
  redo: "m16 5 5 5-5 5m5-5H10a6 6 0 0 0 0 12h2",
  copy: "M9 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2ZM16 5V4a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2",
  code: "M6 7 1 12l5 5m12-10 5 5-5 5M14.5 4l-5 16",
  import: "M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3M12 15V3m-5 5 5-5 5 5",
  camera: "M3 6h4l2-3h6l2 3h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Zm13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  focus: "M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6M9 12h6m-3-3v6",
  isometric: "m12 2 9 5v10l-9 5-9-5V7l9-5ZM3 7l9 5 9-5m-9 5v10",
  top: "M3 3h18v18H3zM3 9h18M9 9v12",
  grid: "M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18",
  snap: "M3 4h6v9a3 3 0 1 0 6 0V4h6v9a9 9 0 0 1-18 0V4ZM3 9h6m6 0h6",
  check: "m4 12 5 5L20 6",
  plus: "M5 12h14M12 5v14",
  minus: "M5 12h14",
  close: "M6 6l12 12M6 18 18 6",
  delete: "M3 6h18m-12 0V3h6v3m-10 0 1.5 15h11L19 6M10 10v7m4-7v7",
  rotate: "M20 5v6h-6m6 0a8 8 0 1 0-.8 5",
  layer: "m12 3 10 5-10 5-10-5ZM2 12l10 5 10-5M2 16l10 5 10-5",
  down: "m6 9 6 6 6-6",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  mouse: "M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0V9Zm7-7v8m-7 0h14",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.5 2.6C12 12.5 12 13 12 14m0 3v.2",
  save: "M5 3h12l4 4v14H3V3h2Zm2 0v6h9V3M7 21v-8h10v8",
  move: "M3 12h18M12 3v18m-3-15 3-3 3 3m-6 12 3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3",
};
export function Icon({ name, size = 17 }: { name: keyof typeof paths; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

const top = "#e7e8e4", mid = "#a9afb3", dark = "#676d74", accent = "#dfff4f";
const symbols = {
  quarter: <>
    <path d="M6 24Q30 32 30 9L46 3v24L24 36Z" fill={mid} />
    <path d="m6 24 17-7Q45 23 46 3L61 10Q61 34 24 36Z" fill={top} />
    <path d="M24 36q31-12 31-23l6-3v13Z" fill={dark} />
    <path d="m38 6 8-3 15 7-6 3Z" fill={mid} />
    <path d="M38 6q0 17-15 19" fill="none" stroke="#82868a" />
  </>,
  bank: <>
    <path d="M7 25 36 6l7-3 19 9-30 20-6 3Z" fill={top} />
    <path d="m26 35 29-20 7-3v9Z" fill={dark} />
    <path d="m36 6 7-3 19 9-7 3Z" fill={mid} />
  </>,
  mini: <>
    <path d="m4 13 6-3 16 7 17-11 5-2 16 8-1 8-43 17-16-8Z" fill={mid} />
    <path d="m10 10 15 7q0 12 18 5 15-6 15-8L43 6Q43 17 26 19 15 18 10 10Z" fill={top} />
    <path d="m20 19 5-2q0 12 16 6t17-9l6-2v8L20 37Z" fill={dark} />
    <path d="m4 13 6-3 15 7-5 2Zm39-7 5-2 16 8-6 2Z" fill={top} />
  </>,
  bowl: <>
    <ellipse cx="34" cy="24" rx="27" ry="12" fill={dark} />
    <path d="M7 24v-7h54v7" fill={dark} stroke="none" />
    <ellipse cx="34" cy="17" rx="27" ry="12" fill={top} />
    <ellipse cx="34" cy="17" rx="22" ry="9" fill={dark} />
    <path d="M15 21Q34 7 53 21Q34 31 15 21" fill={mid} stroke="none" />
  </>,
  floor: <>
    <path d="M4 23 38 7l26 11-34 16Z" fill={top} /><path d="m4 23 26 11 34-16" stroke={dark} strokeWidth="2" fill="none" />
    <path d="m21 15 26 11M17 28l34-16" stroke={mid} />
  </>,
  platform: <>
    <path d="M4 20 38 4l26 11-34 16Z" fill={top} />
    <path d="m4 20 26 11v5L4 25Z" fill={mid} /><path d="m30 31 34-16v5L30 36Z" fill={dark} />
    <path d="m4 26 26 11 34-16" fill="none" stroke="#131517" strokeWidth="2.5" />
  </>,
  box: <>
    <path d="M5 22 47 5l16 7-42 17Z" fill={top} />
    <path d="m5 22 16 7v7L5 29Z" fill={mid} />
    <path d="m21 29 42-17v7L21 36Z" fill={dark} />
    <path d="m5 24 16 7 42-17" fill="none" stroke="#222528" strokeWidth="2" />
  </>,
  rail: <>
    <path d="m6 35 56-23" stroke="#515559" strokeWidth="2" />
    <path d="M12 32V18m22 5V9m22 5V1" stroke={mid} strokeWidth="3" />
    <path d="M6 21 62 1" stroke={top} strokeWidth="3.5" transform="translate(0 3)" />
  </>,
  stairs: <>
    <path d="M7 27 38 4l23 10-32 23Z" fill={mid} />
    {[0, 1, 2, 3].map(i => <g key={i} transform={`translate(${i * 8},${-i * 6})`}>
      <path d="m7 24 8-3 22 10-8 3Z" fill={top} /><path d="m7 24 22 10v3L7 27Z" fill={mid} />
    </g>)}
    <path d="m29 37 8-3v-3l8-3v-3l8-3v-3l8-3v-3 11Z" fill={dark} />
  </>,
  nitro: <>
    <path d="M5 25 43 7l20 9-38 18Z" fill={mid} />
    <path d="m5 25 20 9 38-18" fill="none" stroke={dark} strokeWidth="2" />
    <path d="M21 27 47 15m-13-1 14 1-4 8" stroke="#262827" strokeWidth="3.4" fill="none" />
  </>,
  arrow: <path d="m8 28 31-14-10-4 30-4-10 16-5-5-29 15Z" fill={top} />,
  note: <>
    <ellipse cx="34" cy="34" rx="12" ry="4" fill={dark} /><path d="M34 33Q21 20 21 14a13 13 0 0 1 26 0q0 6-13 19Z" fill={accent} />
    <circle cx="34" cy="14" r="5" fill="#222529" />
  </>,
};

export function ShapeIcon({ type }: { type: Piece }) {
  return <svg width="68" height="40" viewBox="0 0 68 40" stroke="#24272a" strokeWidth=".8" strokeLinejoin="round"
    strokeLinecap="round" aria-hidden="true">{symbols[type]}</svg>;
}
