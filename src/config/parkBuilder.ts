export const PARK_BUILDER = {
  storage: "folio:park-builder:1", schema: "folio/park-sketch@1",
  snap: .25, limit: 64, history: 80, titleLength: 60, noteLength: 220,
  zoom: { min: .2, max: 10, step: 1.25 },
  view: {
    yaw: -.38, pitch: .79, min: .16, max: 1.5, orbit: .006, padding: .87,
    height3D: 9.3, span3D: 40, orbitMargin: 8,
  },
  colors: {
    ground: "#16191c", grid: "#34383c", major: "#464a4d",
    body: "#e5e4d9", steel: "#393c40", side: "#b1b2aa", accent: "#dfff4f", ink: "#14161a",
  },
  items: {
    quarter: { name: "Quarter", width: 4, depth: 3, height: 2 },
    bank: { name: "Bank", width: 3, depth: 3, height: 1.25 },
    mini: { name: "Minirampa", width: 4.5, depth: 8, height: 1.5 },
    bowl: { name: "Bowl", width: 6, depth: 8, height: 1.75 },
    floor: { name: "Podłoga", width: 6, depth: 4, height: .14 },
    platform: { name: "Platforma", width: 4, depth: 3, height: .45 },
    box: { name: "Grindbox", width: 3, depth: .75, height: .45 },
    rail: { name: "Poręcz", width: 4, depth: .09, height: .65 },
    stairs: { name: "Schody", width: 3.5, depth: 2, height: .8 },
    nitro: { name: "Nitro", width: 2, depth: 3.5, height: 0 },
    arrow: { name: "Kierunek", width: .75, depth: 4, height: 0 },
    note: { name: "Pinezka", width: 0, depth: 0, height: 0 },
  },
} as const;
