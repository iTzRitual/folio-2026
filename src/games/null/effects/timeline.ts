import type { Cue, NullAudio } from "../audio/index";
import type { Battle, EventKind, GameEvent, RunState } from "../engine/types";
import type { Settings } from "../saves/storage";

const durations: Record<EventKind, number> = {
  visit: 610, deal: 300, limit: 590, play: 270, burn: 205, draw: 210, discard: 150,
  cpu: 188, base: 154, mult: 170, scale: 252, shield: 200, copy: 174, process: 196,
  skip: 238, temp: 190, expire: 166, attack: 565, block: 565, cycle: 136, charge: 1050,
  store: 200, erase: 351, boot: 365, lose: 1410, win: 467, reward: 124, pack: 495,
  install: 255, purchase: 255, compile: 450, reroll: 232, inherit: 380, overflow: 385,
};

export type Step = { from: RunState; to: RunState; events: GameEvent[] };

type Beat = {
  event: GameEvent;
  group: GameEvent[];
  previous?: GameEvent;
  allocation?: number;
  followUp: boolean;
  contact: number;
  before?: Battle;
  start: number;
  length: number;
  combo: number;
  circuit: number;
  from: RunState;
  to: RunState;
  extreme: boolean;
};

export type Frame = Beat & {
  state: RunState;
  arrived: boolean;
  u: number;
  progress: number;
};

type Sound = { id: Cue; at: number; pan: number; rate: number; gain: number };

export const firstDebit = .37;
export const relayContact = .41;
export const protocolContact = .74;

function contactFor(kind: EventKind) {
  switch (kind) {
    case "attack":
    case "block":
    case "limit": return protocolContact;
    case "boot": return .52;
    case "erase": return .86;
    case "discard":
    case "expire": return .77;
    default: return 0;
  }
}

function soundsFor(list: Sound[], beat: Beat, reduced: boolean) {
  const { event, combo, circuit, length, start } = beat;
  const pan = event.port !== undefined ? event.port < 3 ? -.6 : .6
    : event.slot !== undefined ? .5 * (event.slot - 1) : 0;
  const tone = 1 + Math.min(.7, combo * .055 + circuit * .006);
  const add = (id: Cue, u = 0, rate = 1, gain = 1, balance = pan) =>
    list.push({ id, at: start + length * u, pan: balance, rate, gain });
  switch (event.kind) {
    case "deal":
      for (let i = 0; i < (reduced ? 1 : event.count ?? 1); i++) add("card-deal", i / 10, .95 + .045 * i, .6, (i - 2) * .22);
      break;
    case "visit": add("map-connect", .96); break;
    case "play": add("card-play", .86); break;
    case "draw": add("card-deal", 0, 1.16); break;
    case "discard": add("card-deal", 0, .74); break;
    case "burn": add("card-burn"); break;
    case "temp": add("fork", .12, 1 + (event.slot ?? 0) * .11, .8); break;
    case "shield": add("guard", .1); break;
    case "copy": add("fork", 0, tone, .8); break;
    case "process": add("process-trigger", circuit ? .84 : .97, tone, circuit ? .63 : .9); break;
    case "base": if (!circuit) add("mult-step", 0, .82 * tone, .65); break;
    case "mult": add("mult-step", 0, tone); break;
    case "scale": if (!circuit || circuit % 6 === 0) add("mult-double", 0, tone, circuit ? .64 : 1); break;
    case "cpu": add("cpu-refund", .68, tone); break;
    case "expire": add("process-expire", .8, 1, .6); break;
    case "overflow": add("overflow"); break;
    case "block":
    case "limit":
    case "attack":
      if (!beat.followUp) add("protocol-scan", beat.contact, 1, .8);
      if (event.kind === "attack" && beat.before?.intent.action === "DRAIN" && !event.count) break;
      if (event.kind === "attack" && beat.before?.intent.action === "DRAIN" && event.count === 2) {
        add("protocol-hit", firstDebit, 1.18, .64);
      }
      add(event.kind === "block" ? "guard" : "protocol-hit", beat.contact, beat.followUp ? 1.18 : 1);
      break;
    case "charge":
      if (event.via) add("map-select", relayContact, 1.18, .83);
      if (event.targets?.length) add("broadcast", .98);
      else {
        add("payload-charge", .62);
        add("payload-send", .995);
        add("payload-impact", 1);
      }
      break;
    case "store": add("ui-confirm"); break;
    case "erase": add("process-expire", beat.contact); break;
    case "boot": add(event.snapshot?.hosts.some(h => h.id === event.source && h.online) ? "process-trigger" : "ui-denied", beat.contact,
      event.source === "A" ? 1.22 : 1.55, .88, event.source === "A" ? -.76 : .76); break;
    case "win": add("victory", .85); break;
    case "lose": add("defeat", .84); break;
    case "pack": add("market-pack", .94); break;
    case "install": add("market-install", .54); break;
    case "purchase": add("market-buy", .08); break;
    case "compile": add("compiler-build", .84); break;
    case "reroll": add("map-select", .36); break;
    case "inherit": add("broadcast", .85); break;
  }
}

export class Playback {
  private readonly beats: Beat[] = [];
  private readonly sounds: Sound[] = [];
  private position = 0;
  private nextSound = 0;
  readonly replay: boolean;
  readonly duration: number;

  constructor(from: RunState, to: RunState, events: GameEvent[], settings: Settings, steps?: Step[]) {
    this.replay = !!steps;
    let start = 0;
    for (const step of steps ?? [{ from, to, events }]) start = this.add(step, settings, start);
    this.duration = settings.speed ? start : 0;
    this.sounds.sort((a, b) => a.at - b.at);
  }

  private add({ from, to, events }: Step, settings: Settings, start: number) {
    const extreme = events.some(e => e.kind === "overflow");
    let combo = 0, circuit = 0;
    let before = from.battle ?? undefined;
    let previous: GameEvent | undefined;
    let wall = false;
    for (const event of events) {
      let length = durations[event.kind];
      const allocation = event.kind === "play" && !event.targets?.length ? events.find(e => e.kind === "temp")?.slot : undefined;
      const isolated = (event.kind === "attack" || event.kind === "block") && before?.intent.action === "ISOLATE";
      const followUp = wall && isolated;
      if (isolated) wall = true;
      if (followUp) length = 148;
      if (event.kind === "process") {
        combo++;
        if (event.message.startsWith("Circuit")) circuit++;
      }
      if (extreme && circuit) {
        if (event.kind === "process") {
          length = circuit <= 3 ? 136 : Math.max(43, 82 - circuit * 2);
          if (circuit === 36) length += 187;
        }
        if (event.kind === "scale") length = circuit === 36 ? 126 : circuit <= 3 ? 56 : 19;
      }
      if (event.kind === "charge" && event.targets) length = event.via ? 814 : 532;
      if (event.kind === "boot") length = 272;
      if (event.kind === "expire" && before?.hosts.length) length = 88;
      if (event.kind === "reward" && !event.snapshot) length = 0;
      else if (this.replay && !event.snapshot) length = Math.max(length, 790);
      if (event.kind === "cycle" && !before) length = 0;
      if (settings.reduced) length = Math.min(length, circuit ? 32 : 104);
      length /= settings.speed || 1;
      const beat = { event, group: events, previous, before, combo, circuit, length, start, from, to, extreme, allocation,
        followUp, contact: contactFor(event.kind) };
      if (length > 0) {
        this.beats.push(beat);
        soundsFor(this.sounds, beat, settings.reduced);
        start += length;
      }
      previous = event;
      before = event.snapshot;
    }
    return start;
  }

  schedule(audio: NullAudio, elapsed = 0) {
    this.nextSound = 0;
    this.pump(audio, elapsed);
  }

  pump(audio: NullAudio, elapsed: number) {
    while (this.nextSound < this.sounds.length) {
      const { id, at, ...mix } = this.sounds[this.nextSound];
      if (this.replay && at > elapsed + 1400) return;
      if (at >= elapsed) audio.play(id, { ...mix, sync: true, delayMs: at - elapsed });
      this.nextSound++;
    }
  }

  queue() {
    return this.beats.slice(this.position).map(beat => beat.event);
  }

  frame(elapsed: number): Frame | undefined {
    if (elapsed >= this.duration) return;
    let beat = this.beats[this.position];
    while (beat && elapsed >= beat.start + beat.length) beat = this.beats[++this.position];
    if (!beat) return;
    const { event, before, from, to } = beat;
    const u = Math.max(0, (elapsed - beat.start) / beat.length);
    const arrived = u >= beat.contact;
    let state = from;
    if (event.snapshot) {
      let battle = before && !arrived ? before : event.snapshot;
      if (before && !arrived && u >= firstDebit && event.kind === "attack" && event.count === 2 && before.intent.action === "DRAIN") {
        battle = { ...before, cpu: before.cpu - 1, threshold: (event.before.threshold + event.after.threshold) / BigInt(2) };
      }
      state = {
        ...to, phase: "battle", battle, report: null, credits: event.after.credits,
        deck: to.deck.length < from.deck.length && (event.kind === "play" || event.kind === "burn") ? from.deck : to.deck,
      };
    }
    return { ...beat, u, arrived, state, progress: elapsed / this.duration };
  }
}
