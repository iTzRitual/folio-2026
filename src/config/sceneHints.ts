export const SCENE_HINTS = {
  lead: .24, period: 7.8, speed: .64, start: .12, trail: .38,
  approach: 14, release: 7.2, reach: 142, maxStep: .13,
  maskLimit: 2550, maskScale: 1.24, padding: 12, markerSize: 24, visitedBrightness: .72,
} as const;

export const sceneTargets = {
  screen: {
    names: ["CRT_Housing", "CRT_Bezel", "CRT_Glass", "CRT_Screen"],
    channel: 0, point: [.812, .072], delay: 0,
  },
  panel: {
    names: ["CRT_ControlPanel"], channel: 1, point: [.718, .59], delay: .32,
  },
  keyboard: {
    names: ["Keyboard_Chassis", "Keyboard_TopPlate", "Keyboard_Legends"],
    channel: 2, point: [.162, .46], delay: .65,
  },
  deck: {
    names: ["Skateboard_Deck", "Truck_Nose", "Truck_Tail"], channel: 2, point: [.906, .53], delay: .95,
  },
  leftSpeaker: {
    names: ["LeftSpeakerCase"], maskRoot: "LeftSpeaker", channel: 4, point: [.45, .35], delay: .48,
  },
  rightSpeaker: {
    names: ["RightSpeakerCase"], maskRoot: "RightSpeaker", channel: 4, point: [.55, .35], delay: .48,
  },
  cabinetPlayer: {
    names: ["Platter_FeltMat"], channel: 3, point: [.5, .5], delay: 0,
  },
  rack: {
    names: ["Sleeve_folded_collection"], channel: 2, point: [.5, .55], delay: 1.36,
  },
  sleeve: {
    names: ["RecordSleeve"], channel: 2, point: [.606, .535], delay: 1.26,
  },
  player: {
    names: ["Chassis_UpperShell", "Chassis_RoundedFrontFascia"], channel: 3, point: [.46, .52], delay: 1.26,
  },
  record: {
    names: ["VinylRecord"], channel: 2, point: [.73, .42], delay: 0,
  },
  back: {
    names: ["Desk_Tabletop", "CRT_Housing", "CRT_Bezel", "CRT_Glass", "CRT_Screen", "CRT_RearCasing", "Keyboard_Chassis"],
    channel: 0, point: [.32, .36], delay: .78,
  },
} as const;

export type SceneTarget = keyof typeof sceneTargets;
