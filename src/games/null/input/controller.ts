import type { GameOptions } from "../api";
import type { NullAudio } from "../audio/index";
import { simulate, type Demo } from "../compiler/simulate";
import { patchable } from "../compiler/patch";
import { branches, cardSpec, isProcess, type Card, type Instance } from "../content/catalog";
import { strainNames, type Strain } from "../content/strains";
import { Playback, type Frame, type Step } from "../effects/timeline";
import { handOf } from "../engine/battle";
import { hasPlay, legalTargets, playError, routes } from "../engine/legality";
import { dispatch, newRun, preview } from "../engine/run";
import { payload } from "../engine/transaction";
import type { Command, GameEvent, HostId, Mode, RunState } from "../engine/types";
import { price, rerollCost } from "../market/exchange";
import { currentNode } from "../network/graph";
import type { Saves, Settings } from "../saves/storage";
import { freePorts, helpPages, inDeck, menuOptions, selectable, targetsFor, view, type Screen, type View } from "./choices";

type Question = { title: string; detail: string; yes: string; accept: () => void };
type EditSeed = (seed: string, accept: (seed: string) => void) => void;
export const logPageSize = 8;
const newSeed = () => {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return "N-" + values[0].toString(36).toUpperCase().padStart(7, "0");
};

export class Controller {
  private pages = [view("boot")];
  private previews = new Map<string, ReturnType<typeof preview>>();
  private startTime = 0;
  private audio: NullAudio;
  private editSeed: EditSeed;
  private after?: () => void;
  private lastSound = -500;
  private restoring = false;
  private recorded: Step[] = [];
  readonly options: GameOptions;
  readonly saves: Saves;
  time = 0;
  entered = 0;
  selectedAt = 0;
  deniedAt = -999;
  notice = "";
  seed = newSeed();
  mode: Mode = "signal";
  strain: Strain = "CLASSIC";
  question?: Question;
  demo?: Demo;
  events: GameEvent[] = [];
  frame?: Frame;
  playback?: Playback;

  constructor(saves: Saves, audio: NullAudio, options: GameOptions, editSeed: EditSeed) {
    this.saves = saves;
    this.options = options;
    this.audio = audio;
    this.editSeed = editSeed;
    this.mode = saves.current?.mode ?? "signal";
    this.strain = saves.current?.strain ?? "CLASSIC";
    this.audio.setVolume(this.settings.volume, this.settings.muted);
    if (this.settings.reduced || options.embedded || !this.settings.speed) this.pages = [view("menu")];
  }

  get settings() { return this.saves.settings; }
  get page() { return this.pages[this.pages.length - 1]; }
  get screen() { return this.page.screen; }
  get cursor() { return this.page.cursor; }
  get age() { return this.time - this.entered; }
  get elapsed() { return this.time - this.startTime; }
  get paused() { return this.pages.some(p => p.screen === "pause"); }
  get busy() { return !!this.playback && !this.paused; }
  get state() { return this.saves.current; }
  get display() { return this.busy ? this.frame?.state : this.state; }
  get reactions() { return this.saves.recent; }
  get logEntries() {
    const end = this.reactions.length - this.page.page * logPageSize;
    return this.reactions.slice(Math.max(0, end - logPageSize), end);
  }
  get key() { return this.find("battle")?.cursor ?? 0; }
  get card() { return this.state?.battle ? handOf(this.state)[this.key] : undefined; }
  get targets() { return this.state?.battle ? targetsFor(this.state, this.key) : []; }
  get twin() { return this.card?.patch === "TWIN LINK"; }
  get destination() {
    if (this.screen !== "target") return this.card && this.state ? legalTargets(this.state, this.card)[0] ?? [] : [];
    if (this.twin) return this.page.selected;
    return this.targets[this.cursor] ? [this.targets[this.cursor]] : [];
  }
  get optionsList() { return menuOptions(this.screen, this.state, this.settings, !!this.options.embedded, this.seed, this.mode === "deep", this.strain); }
  get offer() { return this.state?.stock[this.find("market")?.cursor ?? this.cursor]; }
  get component() {
    const source = this.find("compiler");
    return source && this.state ? inDeck(this.state, !!source.page)[source.cursor] : undefined;
  }
  get patchIndex() { return this.find("patch")?.cursor ?? 0; }
  get closePreview() { return this.peek({ type: "END" }); }
  get canRelease() {
    if (!this.state?.battle || this.state.phase !== "battle") return false;
    return this.state.battle.hosts.length
      ? routes(this.state).some(r => this.peek(r.command).ok)
      : this.peek({ type: "OVERLOAD" }).ok;
  }

  get primary() {
    if (this.busy || this.screen !== "battle" || this.page.manual || !this.state?.battle) return "play";
    if (this.canRelease) return "release";
    return hasPlay(this.state) ? "play" : "end";
  }

  private find(screen: Screen) { return this.pages.findLast(item => item.screen === screen); }

  peek(command: Command) {
    const key = JSON.stringify(command);
    let result = this.previews.get(key);
    if (!result) {
      result = preview(this.state!, command);
      this.previews.set(key, result);
    }
    return result;
  }

  configure(patch: Partial<Settings>, system = false) {
    const silent = this.settings.muted || !this.settings.volume;
    const wasReduced = this.settings.reduced;
    this.saves.configure(patch, system);
    this.audio.setVolume(this.settings.volume, this.settings.muted);
    if (!this.settings.echoes) this.options.onOutcome?.(null);
    const skipMotion = !this.settings.speed || (!wasReduced && this.settings.reduced);
    if (skipMotion && (this.busy || this.screen === "boot")) this.skip();
    else if (silent && !this.settings.muted && this.settings.volume) this.resumeAudio();
  }

  tick(ms: number) {
    this.time += ms;
    if (this.screen === "boot" && this.age >= 1480 / (this.settings.speed || 1)) this.home();
    if (this.playback && this.paused) this.startTime += ms;
    if (this.busy) {
      this.frame = this.playback!.frame(this.elapsed);
      if (!this.frame) this.settle();
      else if (this.playback!.replay) this.playback!.pump(this.audio, this.elapsed);
    }
  }

  resumeAudio() {
    if (this.busy) this.playback!.schedule(this.audio, this.elapsed);
  }

  background() {
    if (this.options.embedded || this.paused || !this.state || this.screen === "setup") return;
    if (this.busy || (this.state.phase !== "complete" && this.pages[0].screen === this.state.phase)) this.action("pause");
  }

  skip() {
    if (this.screen === "boot") return this.home();
    if (!this.playback) return;
    this.audio.cancel();
    this.settle();
  }

  private enter(page: View, reset = false) {
    this.pages = reset ? [page] : [...this.pages, page];
    this.entered = this.selectedAt = this.time;
    this.notice = "";
  }

  private back() {
    if (this.pages.length === 1) {
      if (this.screen !== "menu") this.action("pause");
      return;
    }
    const resume = this.screen === "pause";
    this.pages.pop();
    this.page.armed = -1;
    this.entered = this.selectedAt = this.time;
    this.notice = "";
    this.audio.play("ui-back");
    if (resume && this.playback && (!this.settings.speed || this.settings.reduced)) this.skip();
    else if (resume) this.resumeAudio();
  }

  private home() {
    this.cancel();
    this.enter(view("menu"), true);
  }

  reset() {
    this.home();
    this.saves.save(null);
    this.saves.record([], true);
    this.recorded = [];
    this.events = [];
    this.previews.clear();
    this.options.onOutcome?.(null);
  }

  private ask(title: string, detail: string, yes: string, accept: () => void) {
    this.question = { title, detail, yes, accept };
    this.enter(view("confirm"));
  }

  private deny(message: string) {
    this.notice = message;
    this.deniedAt = this.time;
    this.audio.play("ui-denied");
  }

  private cancel() {
    this.audio.cancel();
    this.frame = this.playback = this.after = undefined;
    this.restoring = false;
  }

  private settle() {
    this.frame = this.playback = undefined;
    const s = this.state!;
    const after = this.after;
    this.after = undefined;
    if (after) after();
    else {
      const cursor = s.phase === "battle" ? this.nextPlayable() : 0;
      this.enter(view(s.phase, cursor), true);
    }
    if (s.report?.final && this.settings.echoes && !this.restoring && s.phase === "report") {
      this.options.onOutcome?.(s.report.secret ? "secret" : s.report.status === "HALTED" ? "defeat" : "victory");
    }
    this.restoring = false;
  }

  private nextPlayable() {
    const s = this.state!;
    const cards = handOf(s);
    if (s.battle!.protocol === "SIEVE" && s.battle!.cycle === 1) {
      const step = s.battle!.base ? "AMPLIFY" : "INJECT";
      const lesson = cards.findIndex(c => c?.kind === step && !playError(s, c));
      if (lesson >= 0) return lesson;
    }
    const first = cards.findIndex(c => c && !playError(s, c));
    return first < 0 ? Math.max(0, cards.findIndex(Boolean)) : first;
  }

  private playEvents(from: RunState, state: RunState, events: GameEvent[], after?: () => void, steps?: Step[]) {
    const repeating = !!steps && state === this.state;
    if (!repeating) this.saves.save(state);
    this.previews.clear();
    this.notice = "";
    this.events = events;
    if (this.options.lab) this.recorded = steps ?? (events.length ? [{ from, to: state, events }] : []);
    if (events.length && !repeating) this.saves.record(events, !!steps);
    this.after = after;
    this.startTime = this.time;
    this.playback = new Playback(from, state, events, this.settings, steps);
    this.frame = this.playback.frame(0);
    if (!this.frame) {
      if (events.length) this.audio.play("ui-confirm");
      this.settle();
    } else this.resumeAudio();
  }

  load(state: RunState, events: GameEvent[] = []) {
    const prior = this.state;
    this.cancel();
    this.events = events;
    this.recorded = [];
    this.saves.record([], true);
    this.seed = state.seed;
    this.mode = state.mode;
    this.strain = state.strain ?? "CLASSIC";
    const continuation = prior && prior.seed === state.seed && prior.phase === "battle" && state.battle &&
      prior.battle?.protocol === state.battle.protocol && prior.history.length + 1 === state.history.length;
    const from = continuation ? prior : state;
    this.enter(view(state.battle && events.length ? "battle" : state.phase), true);
    const playable = events.some(e => e.snapshot) ? events : [];
    this.playEvents(from, state, playable);
  }

  replay(steps = this.recorded) {
    if (!this.options.lab || !steps.length) return;
    const state = steps.at(-1)!.to;
    this.cancel();
    this.seed = state.seed;
    this.mode = state.mode;
    this.strain = state.strain ?? "CLASSIC";
    this.enter(view(state.phase), true);
    this.playEvents(steps[0].from, state, steps.flatMap(step => step.events), undefined, steps);
  }

  private begin() {
    const { state, events } = newRun(this.seed, this.mode, { strain: this.strain });
    if (this.state?.report?.final) this.options.onOutcome?.(null);
    this.load(state, events);
    this.configure({ taught: true });
  }

  private restart() {
    this.seed = this.state!.seed;
    this.mode = this.state!.mode;
    this.strain = this.state!.strain ?? "CLASSIC";
    this.begin();
  }

  private issue(command: Command, after?: () => void) {
    const from = this.state!;
    const result = dispatch(from, command);
    if (!result.ok) return this.deny(result.error);
    if (this.screen === "confirm") this.pages.pop();
    this.playEvents(from, result.state, result.events, after);
  }

  private cycle() {
    const s = this.state!;
    const b = s.battle!;
    const final = b.cycle === b.limit;
    if (final || (b.cpu && hasPlay(s))) {
      const result = this.closePreview;
      if (!result.ok) return this.deny(result.error);
      const value = result.after ? payload(result.after) : payload(b);
      if (final && !b.hosts.length && this.canRelease) return this.release();
      const reason = final ? b.hosts.length
        ? "Ending without both copies erases the source. Go back to SEND or confirm erasure."
        : "After bonuses " + value + " / " + b.threshold + ". Short by " + (b.threshold - value) + ". You can still go back."
        : b.cpu + " CPU left. The protocol will act and your hand will be discarded.";
      return this.ask(final ? "LAST CYCLE" : "END CYCLE", reason, final ? "Accept defeat" : "End cycle", () => this.issue({ type: "END" }));
    }
    this.issue({ type: "END" });
  }

  private release(host?: HostId) {
    if (this.screen !== "battle" && this.screen !== "routes") return;
    const s = this.state!;
    if (s.battle!.hosts.length) {
      const options = routes(s);
      const first = host
        ? options.findIndex(r => r.command.hosts.length === 1 && r.command.hosts[0] === host)
        : options.findIndex(r => this.peek(r.command).ok);
      const index = Math.max(0, first);
      if (this.screen !== "routes") return this.enter(view("routes", index));
      this.page.armed = -1;
      this.select(index);
      return;
    }
    const command = { type: "OVERLOAD" } as const;
    const result = this.peek(command);
    if (!result.ok) return this.deny(result.error);
    const value = result.after ? payload(result.after) : payload(s.battle!);
    this.ask("OVERLOAD", "Deliver " + value + " / " + s.battle!.threshold + " to " + s.battle!.protocol + " before its next action.", "Fire payload", () => this.issue(command));
  }

  private playCard(card: Card) {
    const s = this.state!;
    const error = playError(s, card);
    if (error) return this.deny(error);
    const spec = cardSpec(card);
    if (spec.target !== "none" && this.screen !== "target") return this.enter(view("target"));
    if (this.twin && this.destination.length < 2) {
      const id = this.targets[this.cursor];
      if (!this.page.selected.includes(id)) this.page.selected.push(id);
      this.move(1);
      return;
    }
    this.issue({ type: "PLAY", id: card.id, targets: this.destination });
  }

  private selectOffer() {
    const s = this.state!;
    const item = s.stock[this.cursor];
    if (!item || s.sold.includes(item)) return this.deny("Offer already sold.");
    if (s.phase === "cache") {
      if (!isProcess(item)) this.issue({ type: "TAKE", item });
      return;
    }
    if (price(item) > s.credits) return this.deny("Short by " + (price(item) - s.credits) + " CR.");
    if (isProcess(item)) return this.enter(view("install", freePorts(s)[0]));
    this.ask("BUY " + item, "Add to deck for " + price(item) + " CR. Balance after purchase " + (s.credits - price(item)) + " CR.", "Confirm buy", () => this.buy({ type: "BUY", item }));
  }

  private buy(command: Extract<Command, { type: "BUY" }>) {
    const index = this.find("market")!.cursor;
    this.issue(command, () => {
      const s = this.state!;
      const first = s.stock.findIndex((k, i) => i > index && !s.sold.includes(k));
      this.enter(view("market", first < 0 ? Math.max(0, s.stock.findIndex(k => !s.sold.includes(k))) : first), true);
      this.notice = command.item + (command.port !== undefined ? " installed." : " added to deck.");
    });
  }

  private install() {
    const item = this.offer!;
    const port = this.cursor;
    const old = this.state!.slots[port];
    this.buy({ type: "BUY", item, port, replace: old?.id });
  }

  private patch(item: Instance) {
    const s = this.state!;
    if (!s.patches) return this.deny("All patches spent. Return to the network.");
    if (item.patch || !branches[item.kind]) return this.deny(item.patch ? "Already compiled." : "No branch for this item.");
    if (this.screen === "compiler") return this.enter(view("patch"));
    const tab = this.find("compiler")!.page;
    const branch = branches[item.kind]![this.patchIndex].name;
    this.issue({ type: "COMPILE", id: item.id, branch }, () => {
      const keep = inDeck(this.state!, !!tab).some(i => !i.patch && branches[i.kind]);
      this.enter(view("compiler", 0, keep ? tab : 1 - tab), true);
      this.notice = branch + " installed. " + this.state!.patches + " patches left.";
    });
  }

  private leave() {
    const s = this.state!;
    if (s.phase === "cache") return this.issue({ type: "TAKE" });
    if (s.phase === "compiler" && s.patches && patchable(s).length) {
      return this.ask("LEAVE COMPILER", "Discard " + s.patches + " unused " + (s.patches === 1 ? "patch" : "patches") + " on disconnect?", "Leave", () => this.issue({ type: "NEXT" }));
    }
    this.issue({ type: "NEXT" });
  }

  private confirm(): void {
    const option = this.optionsList[this.cursor];
    if (option) return this.action(option[0]);
    switch (this.screen) {
      case "boot": return this.home();
      case "confirm": return this.question?.accept();
      case "report": return this.issue({ type: "NEXT" });
      case "complete": return this.options.embedded ? this.action("exit") : this.home();
      case "battle": {
        const primary = this.primary;
        if (primary !== "play") return this.action(primary);
        return this.card ? this.playCard(this.card) : this.deny("Choose a function or end this cycle.");
      }
      case "target": return this.card ? this.playCard(this.card) : this.deny("Choose a function or end this cycle.");
      case "routes": {
        const route = routes(this.state!)[this.cursor];
        if (!route) return this.deny("No open host.");
        const result = this.peek(route.command);
        if (!result.ok) return this.deny(result.error);
        if (result.outcome?.status === "HALTED") return this.ask("LAST PULSE", "This route cannot boot both hosts. The run will end.", "Send anyway", () => this.issue(route.command));
        return this.issue(route.command);
      }
      case "map": return this.issue({ type: "VISIT", node: currentNode(this.state!).next[this.cursor] });
      case "market":
      case "cache": return this.selectOffer();
      case "install": return this.install();
      case "rewire": {
        const id = this.page.selected[0];
        if (!id) {
          this.page.selected.push(this.state!.slots[this.cursor]!.id);
          this.page.armed = -1;
          this.move(1);
          return;
        }
        const port = this.cursor;
        const cursor = this.find("market")!.cursor;
        this.issue({ type: "REWIRE", id, port }, () => {
          this.enter(view("market", cursor), true);
          this.notice = "Port order changed.";
        });
        return;
      }
      case "patch":
      case "compiler": return this.component ? this.patch(this.component) : this.deny("No components installed.");
      case "inherit": return this.issue({ type: "INHERIT", host: this.cursor ? "B" : "A" });
      case "help": return this.action("next");
      case "simulation": return this.action("simulate");
      default: this.back();
    }
  }

  private adjust(id: string, delta: number, wrap = false) {
    const s = this.settings;
    const level = (n: number) => {
      const next = Math.round(n * 10) + delta;
      return (wrap && next > 10 ? 0 : Math.max(0, Math.min(10, next))) / 10;
    };
    switch (id) {
      case "mode": this.mode = this.mode === "signal" ? "deep" : "signal"; break;
      case "strain": this.strain = strainNames[(strainNames.indexOf(this.strain) + delta + strainNames.length) % strainNames.length]; break;
      case "mute": this.configure({ muted: !s.muted }); break;
      case "crt": this.configure({ crt: level(s.crt) }); break;
      case "volume": this.configure({ volume: level(s.volume), muted: false }); break;
      case "speed": this.configure({ speed: (s.speed + delta + 3) % 3 as Settings["speed"] }); break;
      case "reduced": this.configure({ reduced: !s.reduced }); break;
      case "contrast": this.configure({ contrast: !s.contrast }); break;
      case "echoes": this.configure({ echoes: !s.echoes }); break;
      default: return false;
    }
    const selected = this.optionsList.findIndex(option => option[0] === id);
    if (selected >= 0) this.page.cursor = selected;
    this.audio.play("ui-confirm");
    return true;
  }

  private indices() {
    const options = this.optionsList;
    if (options.length) return options.map((_, i) => i);
    return this.state ? selectable(this.state, this.page, this.key) : [];
  }

  select(index: number, click = false, hovering = false): void {
    if (this.busy || !this.indices().includes(index)) return;
    if (!hovering) this.page.beforeHover = undefined;
    if (this.screen === "battle" && !this.page.manual) {
      this.page.manual = true;
      this.selectedAt = this.time;
      this.notice = "";
    }
    if (click && this.screen === "target" && this.twin) {
      const id = this.targets[index];
      const marked = this.page.selected;
      this.page.selected = marked.includes(id) ? marked.filter(k => k !== id) : [...marked, id];
      this.page.cursor = index;
      this.audio.play("card-select");
      return;
    }
    if (click && this.cursor === index && this.page.armed === index) return this.confirm();
    if (this.cursor !== index || click) {
      this.selectedAt = this.time;
      this.page.armed = click ? index : -1;
      this.page.cursor = index;
      this.notice = "";
      if (click || this.time - this.lastSound > 64) {
        this.audio.play(click ? "card-select" : this.screen === "map" ? "map-select" : "ui-focus", { gain: click ? 1 : .6 });
        this.lastSound = this.time;
      }
    }
  }

  hover(id: string) {
    if (this.busy) return;
    if (this.screen === "battle") {
      const page = this.page;
      if (id.startsWith("pick:")) {
        page.beforeHover ??= { cursor: page.cursor, armed: page.armed, manual: page.manual };
        this.select(Number(id.slice(5)), false, true);
      } else if (page.beforeHover) {
        Object.assign(page, page.beforeHover);
        page.beforeHover = undefined;
        this.selectedAt = this.time;
        this.notice = "";
      }
      return;
    }
    if (id.startsWith("pick:")) this.select(Number(id.slice(5)));
    const option = this.optionsList.findIndex(o => o[0] === id || id === "less:" + o[0] || id === "more:" + o[0]);
    if (option >= 0) this.select(option);
  }

  move(delta: number): void {
    if (this.screen === "log" || this.screen === "help") return this.action(delta < 0 ? "prev" : "next");
    const indexes = this.indices();
    if (!indexes.length) return;
    const index = indexes.indexOf(this.cursor);
    this.select(indexes[(index + delta + indexes.length * 2) % indexes.length]);
  }

  action(id: string): void {
    if (id === "skip" || (this.busy && id === "ok")) return this.skip();
    if (id === "exit") {
      this.cancel();
      this.options.onExit?.();
      return;
    }
    if (id === "mute") return void this.adjust("mute", 1);
    if (this.screen === "boot") return this.home();
    if (this.busy && !["pause", "back"].includes(id)) return;
    if (id === "back" && this.busy) id = "pause";
    if (id === "back" && this.screen === "battle" && this.page.armed >= 0) {
      this.page.armed = -1;
      this.page.manual = false;
      this.notice = "";
      this.audio.play("ui-back");
      return;
    }
    if (id.startsWith("pick:")) return this.select(Number(id.slice(5)), true);
    if (id.startsWith("less:") || id.startsWith("more:")) return void this.adjust(id.slice(5), id.startsWith("less:") ? -1 : 1);
    if (id.startsWith("inspect:")) return this.enter(view("inspect", Number(id.slice(8))));
    if (this.adjust(id, 1, true)) return;
    switch (id) {
      case "ok": return this.confirm();
      case "back": return this.back();
      case "home": return this.home();
      case "continue":
        if (this.state) {
          this.restoring = true;
          this.audio.play("ui-confirm");
          this.settle();
        }
        return;
      case "new":
        this.seed = newSeed();
        this.audio.play("ui-confirm");
        return this.enter(view("setup"));
      case "seed": return this.editSeed(this.seed, seed => {
        this.seed = seed;
        this.page.cursor = 0;
      });
      case "random":
        this.seed = newSeed();
        this.audio.play("card-deal");
        return;
      case "start":
        if (this.state && !this.state.report?.final) return this.ask("REPLACE SAVE", "Start a new run and replace the saved run on this device?", "New run", () => this.begin());
        return this.begin();
      case "restart": return this.ask("RESTART", "Restart from the first draw with the same seed? This replaces the current run.", "Restart", () => this.restart());
      case "retry": return this.restart();
      case "clear": return this.ask("RESET SAVE", "Remove this local run and clear the desktop signal? Settings stay in place.", "Reset save", () => this.reset());
      case "help":
      case "settings":
      case "log":
        this.audio.play("ui-confirm");
        return this.enter(view(id));
      case "inspect": return this.enter(view("inspect"));
      case "pause":
        if (this.paused) return this.back();
        if (!this.state) return;
        this.audio.cancel();
        return this.enter(view("pause"));
      case "end": return this.cycle();
      case "host:A": return this.release("A");
      case "host:B": return this.release("B");
      case "release": return this.release();
      case "leave": return this.leave();
      case "rewire": {
        const port = this.state!.slots.findIndex(Boolean);
        if (port < 0) return this.deny("Install a process before rewiring.");
        return this.enter(view("rewire", port));
      }
      case "reroll":
        if (this.state!.rerolled) return this.deny("Stock already refreshed.");
        if (this.state!.credits < rerollCost) return this.deny("Refresh costs " + rerollCost + " CR.");
        return this.ask("REFRESH STOCK", "Replace all offers for " + rerollCost + " CR? One refresh per visit.", "Refresh", () => this.issue({ type: "REROLL" }));
      case "tab":
        this.page.page = 1 - this.page.page;
        this.page.armed = -1;
        this.page.cursor = 0;
        this.notice = "";
        this.audio.play("ui-focus");
        return;
      case "simulate": {
        if (this.screen === "simulation") this.entered = this.time;
        else {
          const s = this.state!;
          const last = s.compiled.at(-1);
          const pending = this.screen === "patch";
          const component = !pending && last ? [...s.slots, ...s.deck].find(i => i?.id === last) : this.component;
          if (!component) return this.deny("Choose a component first.");
          const branch = pending ? branches[component.kind]?.[this.cursor].name : undefined;
          this.demo = simulate(s, component, branch);
          this.enter(view("simulation"));
        }
        this.audio.play("map-connect");
        return;
      }
      case "prev":
      case "next": {
        const d = id === "prev" ? -1 : 1;
        if (this.screen === "help") {
          if (this.page.page + d >= helpPages.length) return this.back();
          this.page.page = Math.max(0, this.page.page + d);
        } else if (this.screen === "log") {
          const max = Math.max(0, Math.ceil(this.reactions.length / logPageSize) - 1);
          this.page.page = Math.max(0, Math.min(max, this.page.page + d));
        } else return this.move(d);
        this.audio.play("ui-focus");
        return;
      }
    }
  }

  keydown(key: string, shift: boolean) {
    const screen = this.screen;
    const act = (id: string) => { this.action(id); return true; };
    if (key === "Escape") return act("back");
    if (key === "m") return act("mute");
    if (key === "Enter") return act("ok");
    if (this.busy || screen === "boot") return key === " " ? act("skip") : false;
    if (key === "Tab" && screen === "target") {
      this.move(shift ? -1 : 1);
      return true;
    }
    if (key.startsWith("Arrow")) {
      const delta = key === "ArrowUp" || key === "ArrowLeft" ? -1 : 1;
      const horizontal = key === "ArrowLeft" || key === "ArrowRight";
      const choice = this.optionsList[this.cursor];
      if (horizontal && choice && this.adjust(choice[0], delta)) return true;
      this.move(!horizontal && screen === "market" ? delta * 3 : delta);
      return true;
    }
    if (key === " " && screen === "battle") return act("end");
    if (key === "o" && screen === "battle") return act("release");
    if (key === "w" && screen === "market") return act("rewire");
    if (key === "r" && (screen === "complete" || screen === "report" && this.state?.report?.status === "HALTED")) return act("retry");
    if (key === "n" && screen === "complete") return act("new");
    if (key === "r" && screen === "market") return act("reroll");
    if (key === "c" && (screen === "compiler" || screen === "inspect")) return act("tab");
    if (key === "s" && (screen === "patch" || screen === "simulation" || screen === "compiler")) return act("simulate");
    if (key === "n" && ["market", "compiler", "cache"].includes(screen)) return act("leave");
    if (key === " " && screen === "confirm" && this.question?.yes === "End cycle") return act("ok");
    if (screen === "menu" && key === "n") return act("new");
    if (screen === "setup" && key === "s") return act("seed");
    if (key === "?" && screen !== "help") return act("help");
    if (key === "i" && screen === "inspect" || key === "l" && screen === "log") return act("back");
    if (this.state && (screen === this.state.phase || screen === "pause")) {
      if (key === "i") return act("inspect");
      if (key === "l") return act("log");
    }
    if (/^[1-9]$/.test(key) && !this.optionsList.length) {
      this.select(Number(key) - 1);
      return true;
    }
    if (["map", "inherit", "patch", "target"].includes(screen) && /^[abc]$/.test(key)) {
      if (screen === "target" && this.card && cardSpec(this.card).target === "host") {
        const index = this.targets.indexOf(key.toUpperCase());
        if (index >= 0) {
          this.notice = "";
          this.select(index, this.twin);
        }
        else if (key !== "c") this.deny("Host " + key.toUpperCase() + " already has a link or copy.");
        return key !== "c";
      }
      this.select(key.charCodeAt(0) - 97, screen === "target" && this.twin);
      return true;
    }
    return false;
  }
}
