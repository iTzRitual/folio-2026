import type { Cue } from "./audio/index";
import type { GameEvent, RunState } from "./engine/types";
import type { Step } from "./effects/timeline";
import type { Settings } from "./saves/storage";

export type DisplayMesh = {
  vertices: Float32Array;
  indices: Uint16Array | Uint32Array;
  map(x: number, y: number): { x: number; y: number } | null;
};

export type GameOptions = {
  projection?: () => DisplayMesh | undefined;
  lab?: boolean;
  embedded?: boolean;
  onExit?: () => void;
  onOutcome?: (ending: "victory" | "defeat" | "secret" | null) => void;
};

export type GameSession = {
  start(): void;
  pause(): void;
  resume(): void;
  destroy(): void;
};

export type LabSession = GameSession & {
  load(state: RunState, events?: GameEvent[]): void;
  replay(steps?: Step[]): void;
  inspect(): {
    state: RunState | null;
    events: GameEvent[];
    queue: GameEvent[];
    settings: Settings;
    screen: string;
    quality: string;
  };
  reset(): void;
  configure(settings: Partial<Settings>): void;
  listen(id: Cue): void;
  skip(): void;
};
