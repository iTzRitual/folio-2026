import { MathUtils, Vector2 } from "three";
import { ControlAnchors } from "./controlAnchors";
import { CONFIG } from "@/config/constants";
import { catalogue, featuredRecord, geometry, leaves, type Edition } from "./catalogue";
import type { RecordPlayer } from "@/lib/recordPlayer";
import type { Origin } from "./layout";

const { clamp, damp, lerp } = MathUtils;
const end = catalogue.length - 1;
const print = CONFIG.workstation.VINYL.COLLECTION;
const index = (n: number) => clamp(n, 0, end);

export class Journey {
  readonly cursor = new Vector2();
  readonly pointer = new Vector2();
  position = 0;
  target = 0;
  relay = false;
  private choice = 0;
  volume = 0;
  wanted = 0;
  sleevePage = -1;
  page = 0;
  openAmount = 0;
  exchange = 1;
  sheetAmount = 1;
  hitVolume = -1;
  private pressedVolume = -1;
  readonly detail = () => (this.wanted * 100 + this.sleevePage + 1) * 4 + 2 * Number(this.sleeveReversed) + Number(this.reversed);
  private changed() {
    for (const listener of this.listeners) listener();
  }
  private displayed = -1;
  private pendingPut = false;
  captionOpacity = 1;
  private pair = -1;
  private partner = -1;
  private preview = -1;
  private listeners = new Set<() => void>();
  readonly snapshot = () => this.preview >= 0 ? this.preview : this.pair >= 0 ? this.pair : this.displayed >= 0 ? this.displayed : this.choice;
  readonly destination = () => this.choice;
  readonly comparison = () => this.pair;
  readonly companion = () => this.partner;
  readonly subscribe = (notify: () => void) => {
    this.listeners.add(notify);
    return () => { this.listeners.delete(notify); };
  };

  get selected() { return this.choice; }
  private set selected(next: number) {
    if (this.choice !== next) {
      this.choice = next;
      this.sleevePage = -1;
      this.openAmount = this.page = 0;
      this.volume = this.wanted = 0;
      this.exchange = this.sheetAmount = 1;
      this.hitVolume = -1;
      if (this.kinetic) this.manual = this.twirl = 0;
      this.reversed = this.sleeveReversed = false;
      this.turn = this.sleeveTurn = 0;
      for (const listener of this.listeners) listener();
    }
  }

  private showPair(first: number, second = first < 0 ? -1 : first + 1) {
    if (this.pair === first && this.partner === second) return;
    this.pair = first;
    this.partner = second;
    for (const listener of this.listeners) listener();
  }

  private showPreview(index: number) {
    if (this.preview === index) return;
    this.preview = index;
    for (const listener of this.listeners) listener();
  }

  present(slides: readonly { slide: number }[]) {
    const current = this.displayed < 0 ? this.original : this.displayed;
    const fan = this.edition === "e";
    const arriving = fan ? 1 - Math.abs(this.position-this.choice) : slides[this.choice].slide;
    const next = this.reduced || arriving >= .78 ? this.choice : current;
    const strength = fan ? 1 - Math.abs(this.position-next) : slides[next].slide;
    this.captionOpacity = this.reduced || this.preview >= 0 || this.pair >= 0 || this.relay && !this.inspecting
      ? 1 : MathUtils.smoothstep(strength,.76,.978);
    if (this.displayed !== next) {
      this.displayed = next;
      for (const listener of this.listeners) listener();
    }
  }

  motionPreference(reduced: boolean) {
    if (reduced) this.manual = 0;
    this.reduced = reduced;
  }
  end() { this.active = false; }

  opened = 0;
  zoom = 0;
  reversed = false;
  turn = 0;
  sleeveReversed = false;
  sleeveTurn = 0;
  reach = 0;
  sourceSlot = -1;
  browse?: { left: number; right: number; travel: number };
  hint = 0;
  pullHint = 0;
  private elapsed = 0;
  private browsed = false;
  inspecting = false;
  returning = false;
  intent = 0;
  active = true;
  velocity = 0;
  pan = 0;
  dragged = false;
  prepared = false;
  hovering = -1;
  pending = -1;
  settling = 0;
  private wheel = 0;
  private wheelX = 0;
  private wheelY = 0;
  private pickup = 0;
  private lastWheel = 0;
  private initialRecord = -1;
  private initialInspect = false;
  private hold = 0;
  private pointerID = -1;
  private from = new Vector2();
  private previous = 0;
  private lastSample = 0;
  private queued = -1;
  private age = 0;
  private atStart = 0;
  private locked = false;
  readonly focus = catalogue.map((_, i) => Number(i === 0));

  readonly original: number;
  changing = false;
  disc = -1;
  manual = 0;
  twirl = 0;
  private needle = -1;
  private stem = 0;
  private lastAngle = 0;
  private lastTouch = 0;
  private down = new Vector2();
  readonly center = new Vector2();
  readonly controls = new ControlAnchors();
  private velocityAtTip = 0;
  private action?: () => boolean | void;

  constructor(readonly edition: Edition, readonly source: Origin, public reduced: boolean,
    public keyboard = false, readonly deck?: RecordPlayer, readonly kinetic = false) {
    this.original = this.room && deck ? deck.current()?.index ?? featuredRecord : 0;
    this.choice = this.target = this.position = this.original;
    this.volume = this.wanted = this.room ? deck?.current()?.print?.number ?? 0 : 0;
    this.focus.fill(0);
    this.focus[this.original] = 1;
  }

  get inRoom() { return this.changing ? this.selected : this.original; }
  get spreading() { return this.sleevePage >= 0; }
  get flipping() {
    return this.turn !== +this.reversed || this.sleeveTurn !== +this.sleeveReversed;
  }
  get movingPrint() {
    return this.sleeveTurn !== +this.sleeveReversed || this.openAmount !== +this.spreading || this.exchange < 1 || this.volume !== this.wanted ||
      this.sheetAmount < 1 || (this.spreading && this.page !== this.sleevePage);
  }
  get touching() { return this.needle !== -1; }

  spin() {
    if (!this.kinetic || !this.inspecting || this.returning || this.touching || this.spreading) return;
    const direction = this.reversed ? 1 : -1;
    if (this.reduced) this.twirl += direction * Math.PI / 14;
    else this.manual = direction * geometry.print.spin;
  }

  choose(number: number) {
    if (this.returning || !this.inspecting || !this.kinetic || this.dragging ||
      !Number.isInteger(number) || !catalogue[this.selected].media[number]) return;
    this.pendingPut = false;
    this.wanted = number;
    this.sleevePage = -1;
    this.changed();
  }

  contents(page = this.spreading ? -1 : 0) {
    if (!this.kinetic || !this.inspecting || this.returning || this.dragging) return;
    if (page !== -1 && !leaves(catalogue[this.selected],this.wanted)[page]) return;
    this.pendingPut = false;
    this.sleevePage = page;
    if (page >= 0) {
      this.sleeveReversed = false;
      this.manual = 0;
      if (!this.openAmount) this.page = page;
    }
    this.changed();
  }

  put() {
    if (!this.room || !this.inspecting || !this.prepared || this.returning) return;
    if (this.spreading) this.contents(-1);
    this.pendingPut = this.movingPrint || this.displayed >= 0 &&
      (this.choice !== this.displayed || this.captionOpacity < 1 || this.zoom < .96 || this.turn !== +this.reversed);
    if (!this.pendingPut) this.pendingPut = this.action?.() === false;
  }

  assign(fn?: () => boolean | void) { this.action = fn; }

  swap() {
    this.changing = true;
    this.leave();
  }

  placeSpindle(x: number, y: number) {
    if (!this.touching) this.center.set(x,y);
  }

  private angle(x: number, y: number, width: number, height: number) {
    return Math.atan2(this.center.y * height - y, x - this.center.x * width);
  }

  spindle(id: number, x: number, y: number, width: number, height: number, now: number) {
    this.manual = 0;
    this.lastTouch = now;
    this.lastAngle = this.angle(x,y,width,height);
    this.stem = this.twirl;
    this.down.set(x,y);
    this.velocityAtTip = 0;
    this.needle = id;
  }

  get room() { return this.edition === "d" || this.edition === "e"; }
  get dragging() { return this.pointerID !== -1; }
  get closing() { return this.returning && this.opened === 0; }

  enter(source: Origin, keyboard: boolean) {
    Object.assign(this.source, source);
    this.keyboard = keyboard;
  }

  skipHint() {
    this.browsed = true;
  }

  startAt(id: string | null, inspect = false) {
    const first = catalogue.findIndex(album => album.id === id);
    if (first < 0) return;
    this.initialInspect = inspect;
    if (first !== this.selected) this.initialRecord = first;
    else if (inspect) this.inspect();
  }

  go(to: number) {
    if (this.returning) return;
    this.browsed = true;
    this.browse = undefined;
    this.pendingPut = false;
    this.initialRecord = -1;
    this.wheel = 0;
    this.wheelX = this.wheelY = 0;
    this.pending = -1;
    this.queued = -1;
    this.target = Math.round(index(to));
    this.relay = this.canCompare() && this.sourceSlot < 0 && Math.abs(this.position-this.target) <= 1.03 && this.position !== this.target;
    this.selected = this.target;
    this.showPair(-1);
  }

  private canCompare() {
    return this.edition === "d" && !this.inspecting && !this.returning && !this.reduced && this.opened === 1;
  }

  flipSleeve() {
    if (!this.kinetic || this.returning || !this.inspecting || this.spreading || this.dragging) return;
    this.pendingPut = false;
    this.sleeveReversed = !this.sleeveReversed;
    this.changed();
  }

  flip() {
    if (!this.room || this.returning || !this.inspecting) return;
    this.pendingPut = false;
    this.sleevePage = -1;
    this.reversed = !this.reversed;
    this.changed();
  }

  inspect(at = this.selected) {
    if (this.returning) return;
    const different = at !== this.selected;
    this.go(at);
    if (this.edition === "c" && !this.inspecting) this.position = this.target;
    this.inspecting = different || !this.inspecting;
    this.reversed = this.sleeveReversed = false;
    this.sleevePage = -1;
    this.changed();
  }

  back() {
    if (this.spreading) {
      this.contents(-1);
      return;
    }
    if (this.inspecting) {
      this.reversed = this.sleeveReversed = false;
      this.inspecting = false;
      this.go(this.selected);
      this.changed();
    } else {
      this.leave();
    }
  }

  leave() {
    if (this.returning) return;
    this.pendingPut = false;
    this.returning = true;
    this.sleevePage = -1;
    this.reversed = this.sleeveReversed = false;
    this.inspecting = false;
    this.showPair(-1);
    this.zoom = this.reduced ? 0 : this.zoom;
    this.cancel();
    this.target = this.selected;
  }

  scroll(dx: number, dy: number, unit: number, time: number) {
    if (this.dragging || this.returning) return;
    if (!dx && !dy) return;
    this.browsed = true;
    this.browse = undefined;
    this.showPair(-1);
    this.pendingPut = false;
    this.initialRecord = -1;
    if (time - this.lastWheel > geometry.wheelCatch) this.snapWheel();
    if (this.wheelX === 0 && this.wheelY === 0) this.pickup = this.target;
    const unitScale = unit === 1 ? 17 : unit === 2 ? geometry.wheelStep : 1;
    this.wheelX += dx * unitScale;
    this.wheelY += dy * unitScale;
    this.wheel = Math.abs(this.wheelX) > Math.abs(this.wheelY) ? this.wheelX : this.wheelY;
    const desired = this.pickup + this.wheel / geometry.wheelStep;
    this.target = index(desired);
    this.relay = this.canCompare() && Math.abs(this.target-this.position) <= 1.15;
    if (desired !== this.target) {
      this.wheelX = this.wheelY = this.wheel = 0;
    }
    if (this.reduced) this.target = Math.round(this.target);
    this.selected = Math.round(this.target);
    this.lastWheel = time;
    this.pending = -1;
    this.settling = geometry.wheelCatch / 1000;
  }

  private snapWheel() {
    if (!this.wheelX && !this.wheelY) return;
    const nudge = Math.abs(this.wheel) > geometry.wheelStep * .30 && Math.round(this.pickup) === Math.round(this.target);
    this.go(nudge ? Math.round(this.pickup) + Math.sign(this.wheel) : this.target);
  }

  aim(x: number, y: number, width: number, height: number) {
    this.cursor.set(clamp((2*x-width)/width,-1,1), clamp((height-2*y)/height,-1,1));
  }

  hover(hit: number) {
    this.hovering = hit;
    if (hit >= 0 && hit !== this.selected && this.opened === 1) this.browsed = true;
    if (this.edition !== "c" || this.inspecting || this.opened < 1 || this.dragging || this.settling > 0) return;
    if (hit !== this.pending) {
      this.pending = hit;
      this.age = 0;
    }
  }

  skim(hit: number) {
    if (this.browse && this.browse.travel > .16) return;
    if (this.sourceSlot !== -1 && this.reach < .08 && hit >= 0 && hit !== this.selected) {
      if (this.browse) this.browse.right = hit;
      this.sourceSlot = hit;
      this.queued = hit;
    }
  }

  press(id: number, x: number, y: number, time: number, hit: number) {
    if (this.returning || this.dragging) return;
    this.browsed = true;
    this.browse = undefined;
    this.showPair(-1);
    this.initialRecord = -1;
    this.from.set(x, y);
    this.pressedVolume = this.hitVolume;
    if (this.room && this.inspecting && this.disc === this.selected && hit === this.selected &&
        (this.pressedVolume < 0 || this.pressedVolume === this.volume) && !this.spreading) {
      this.spindle(id,x,y,innerWidth,innerHeight,time);
    }
    this.snapWheel();
    this.pointerID = id;
    this.lastSample = time;
    this.previous = 0;
    this.pan = 0;
    this.atStart = this.target;
    this.relay = this.canCompare() && hit === this.selected;
    this.dragged = false;
    this.queued = hit;
    this.sourceSlot = this.edition === "d" && !this.inspecting && hit >= 0 && hit !== this.selected ? hit : -1;
    if (this.sourceSlot >= 0 && this.kinetic && this.canCompare()) {
      this.browse = { left: this.selected, right: this.sourceSlot, travel: 0 };
    }
    this.reach = 0;
    this.pending = -1;
    this.settling = 0;
    this.locked = false;
  }

  move(id: number, x: number, y: number, time: number, width: number, height: number) {
    if (this.pointerID !== id || this.returning) return;
    if (this.touching) {
      if (this.needle !== id) return;
      const next = this.angle(x,y,width,height);
      const angle = next - this.lastAngle;
      const step = Math.atan2(Math.sin(angle),Math.cos(angle)) * (this.reversed ? -1 : 1);
      const dt = clamp((time - this.lastTouch)/1000,.006,.12);
      this.twirl += step;
      this.velocityAtTip = lerp(this.velocityAtTip,clamp(step/dt,-18,18),.44);
      this.lastTouch = time;
      this.lastAngle = next;
      if (Math.hypot(x-this.down.x,y-this.down.y) > 5 || Math.abs(this.twirl-this.stem) > .052) this.dragged = true;
      return;
    }
    const dx = this.from.x - x;
    const dy = this.from.y - y;
    if (!this.dragged && Math.hypot(dx, dy) < 6) return;
    if (!this.dragged) this.locked = Math.abs(dy) > Math.abs(dx);
    this.dragged = true;
    if (this.sourceSlot !== -1) {
      if (this.browse) {
        this.reach = MathUtils.smoothstep(-dy,clamp(.017*height,8,18),clamp(height*geometry.browse.pull,66,214));
        return;
      }
      const travel = -dy + dx * (width > height ? .68 : .26);
      this.reach = MathUtils.smoothstep(travel,0,Math.min(264,.275*height));
      this.showPreview(this.reach > (this.preview < 0 ? .54 : .4) ? this.sourceSlot : -1);
      return;
    }
    const stack = this.edition === "b" && !this.inspecting && width < height;
    const pixels = this.locked ? stack ? -dy : dy : dx;
    const scale = this.relay
      ? clamp(Math.min(width*.55,height*.48),132,460)
      : clamp(Math.min(width, height * 1.12) * geometry.dragScale, 102, 330);
    const offset = pixels / scale;
    const elapsed = clamp((time - this.lastSample) / 1000, .006, .085);
    this.pan = lerp(this.pan, (offset - this.previous) / elapsed, .32);
    this.previous = offset;
    this.lastSample = time;
    this.target = index(this.atStart + (this.relay ? clamp(offset,-1,1) : offset));
    const gap = Math.abs(this.target - Math.round(this.target));
    this.showPair(this.relay && gap > (this.pair < 0 ? .34 : .27) ? Math.floor(this.target) : -1);
  }

  release(id: number, time: number, hit: number) {
    if (id !== this.pointerID) return;
    this.pointerID = -1;
    if (this.needle === id) {
      this.needle = -1;
      this.manual = this.reduced || time-this.lastTouch > 92 ? 0 : this.velocityAtTip;
      if (this.kinetic) this.manual = clamp(this.manual, -geometry.print.maxRelease, geometry.print.maxRelease);
      if (!this.dragged && hit === this.selected && this.disc === hit) {
        this.put();
      }
    } else if (this.dragged && this.sourceSlot !== -1) {
      if (this.browse) {
        const { left, right } = this.browse;
        const next = this.reach >= geometry.browse.commit ? right : left;
        this.target = this.selected = next;
      } else if (this.reach >= .13) this.go(this.sourceSlot);
    } else if (this.dragged) {
      const toss = time - this.lastSample < 90 ? clamp(this.pan * .107, -1.65, 1.65) : 0;
      const dest = this.relay
        ? clamp(this.target + clamp(toss,-.34,.34),this.atStart-1,this.atStart+1)
        : this.target + toss;
      this.go(dest);
    } else if (hit >= 0 && hit === this.queued) {
      if (this.kinetic && this.inspecting && this.pressedVolume >= 0 && this.pressedVolume === this.hitVolume) this.choose(this.hitVolume);
      else if (this.spreading) this.contents(-1);
      else if (this.kinetic && this.inspecting && hit === this.selected) this.contents(0);
      else if (this.room && this.inspecting && hit === this.selected) this.flip();
      else if (this.edition === "c" || hit === this.selected) this.inspect(hit);
      else this.go(hit);
    } else if (hit === -1 && this.queued === -1) {
      this.back();
    }
    this.queued = -1;
    this.sourceSlot = -1;
    this.reach = 0;
    this.settling = .22;
    this.showPreview(-1);
    this.dragged = false;
  }

  cancel() {
    this.browse = undefined;
    this.pointerID = this.needle = -1;
    this.manual = 0;
    this.dragged = false;
    this.queued = -1;
    this.sourceSlot = -1;
    this.reach = 0;
    this.go(this.target);
    this.showPreview(-1);
    this.showPair(-1);
  }

  private browseShelf(dt: number) {
    const config = geometry.browse;
    this.hint = 0;
    this.pullHint = 0;
    if (!this.browsed && this.initialRecord < 0 && this.canCompare()) {
      this.elapsed = Math.min(config.finish, this.elapsed + dt);
      this.hint = MathUtils.smootherstep(this.elapsed,config.lead,config.lift) *
        lerp(config.distance,config.rest,MathUtils.smootherstep(this.elapsed,config.lift,config.finish));
      this.pullHint = MathUtils.smootherstep(this.elapsed,config.lead+.13,config.lift+.05) *
        (1 - MathUtils.smootherstep(this.elapsed,config.lift+.05,config.finish));
    }
    const pair = this.browse;
    if (!pair) return;
    if (!this.canCompare()) {
      this.browse = undefined;
      this.showPair(-1);
      return;
    }
    const destination = this.dragging ? .5*this.reach : Number(pair.right === this.selected);
    const advance = damp(pair.travel,destination,this.dragging ? 36 : 17,dt) - pair.travel;
    pair.travel += clamp(advance,-3.15*dt,3.15*dt);
    if (Math.abs(pair.travel - destination) < .001) pair.travel = destination;
    if (Math.abs(.5 - pair.travel) < (this.pair < 0 ? .14 : .18)) this.showPair(pair.left,pair.right);
    else this.showPair(-1);
    if (!this.dragging && pair.travel === destination) this.browse = undefined;
  }

  update(delta: number) {
    if (!this.active) return;
    const dt = clamp(delta, .0001, .055);
    const fast = this.reduced;
    if (this.returning) {
      this.opened = fast ? 0 : Math.max(0, this.opened - dt / (this.changing ? 2.21 : this.room ? geometry.retreat : geometry.returnSeconds));
    } else if (this.prepared) {
      this.opened = fast ? 1 : Math.min(1, this.opened + dt / (this.room ? geometry.approach : geometry.openSeconds));
    }
    if (this.initialRecord >= 0 && !this.returning && this.opened === 1) {
      this.hold += dt;
      if (fast || this.hold >= .26) {
        if (this.initialInspect) this.inspect(this.initialRecord);
        else this.go(this.initialRecord);
      }
    }
    if (this.settling) {
      this.settling = Math.max(0, this.settling - dt);
      if (!this.settling) this.snapWheel();
    }
    if (this.pending >= 0 && !this.inspecting && !this.dragging && !this.returning) {
      this.age += dt;
      if (this.age >= .075) this.go(this.pending);
    }
    const before = this.position;
    if (this.kinetic) this.browseShelf(dt);
    const speed = this.dragged ? 32 : this.inspecting ? 15 : 12;
    if (this.relay && !fast) {
      const rate = this.dragged ? 49 : 16;
      const travel = this.dragged ? 1 : (this.wheel ? 2.66 : 2.18)*dt;
      this.position += clamp(damp(this.position,this.target,rate,dt)-this.position,-travel,travel);
    } else {
      this.position = fast ? Math.round(this.target) : damp(this.position, this.target, speed, dt);
    }
    if (Math.abs(this.position - this.target) < .00025) this.position = this.target;
    if (!this.dragging && !this.settling && this.position === this.target && Number.isInteger(this.target)) this.relay = false;
    if ((this.dragged || this.wheel !== 0) && !this.returning) this.selected = Math.round(this.target);
    this.velocity = fast ? 0 : damp(this.velocity, clamp((this.position - before) / dt, -4, 4), 16, dt);
    this.intent = fast ? 0 : damp(this.intent, this.dragged ? 1 : 0, 15, dt);
    this.zoom = fast ? +this.inspecting : damp(this.zoom, +this.inspecting, this.kinetic ? 7.6 : 11.6, dt);
    if (Math.abs(this.zoom - +this.inspecting) < .0005) this.zoom = +this.inspecting;
    if (this.kinetic && !this.zoom && !this.inspecting) this.twirl = this.manual = 0;
    if (!this.touching && this.manual && !fast) {
      const friction = this.kinetic ? geometry.print.drag : 3.8;
      const after = damp(this.manual,0,friction,dt);
      this.twirl = (this.twirl + (this.kinetic ? (this.manual-after)/friction : dt*this.manual)) % (2*Math.PI);
      this.manual = after;
      if (Math.abs(this.manual) < .02) this.manual = 0;
    }
    const rest = +this.reversed;
    const turnStep = dt / print.TURN_SECONDS;
    this.turn = fast ? rest : this.turn + clamp(rest - this.turn, -turnStep, turnStep);
    const jacket = +this.sleeveReversed;
    this.sleeveTurn = fast ? jacket : this.sleeveTurn + clamp(jacket - this.sleeveTurn, -turnStep, turnStep);
    const exchange = Number(this.wanted === this.volume);
    const swap = dt / print.DISC_TRAVEL_SECONDS;
    this.exchange = fast ? 1 : this.exchange + clamp(exchange - this.exchange,-swap,swap);
    if (fast || this.exchange === 0) {
      if (this.volume !== this.wanted && this.kinetic) this.twirl = this.manual = 0;
      this.volume = this.wanted;
    }
    const leaf = Number(this.spreading && this.sleeveTurn === 0);
    const unfolding = dt / print.BOOK_SECONDS;
    this.openAmount = fast ? leaf : this.openAmount + clamp(leaf-this.openAmount,-unfolding,unfolding);
    const visible = Number(!this.spreading || this.page === this.sleevePage);
    const showingPoster = this.spreading && leaves(catalogue[this.choice],this.volume)[this.page]?.poster;
    const sheet = dt / (showingPoster ? print.BOOK_SECONDS : print.PAGE_SECONDS);
    this.sheetAmount = fast ? 1 : this.sheetAmount + clamp(visible - this.sheetAmount,-sheet,sheet);
    if (fast || this.sheetAmount === 0) this.page = Math.max(0,this.sleevePage);
    if (this.pendingPut && !this.dragging) this.put();
    if (fast) this.pointer.set(0,0);
    else this.pointer.lerp(this.cursor, 1 - Math.exp(-7 * dt));
    for (let i=0; i<this.focus.length; i++) {
      const light = i === this.selected ? 1 : 0;
      this.focus[i] = fast ? light : damp(this.focus[i], light, 12, dt);
    }
  }
}
