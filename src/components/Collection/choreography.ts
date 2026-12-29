import { Euler, MathUtils, Quaternion, Vector3 } from "three";
import { CONFIG } from "@/config/constants";
import { atFrame, type CabinetShot } from "./CabinetShot";
import { catalogue, geometry, leaves } from "./catalogue";
import type { Journey } from "./journey";
import { deskLight, shelfLight } from "./pressing";

const { damp, lerp, smoothstep: s, smootherstep: ease } = MathUtils;
const { abs, sin, exp, PI, min, max } = Math;
const standard = CONFIG.workstation.RECORD_SIZE;
const sleeve = CONFIG.workstation.VINYL.SLEEVE;
const count = catalogue.length;
const print = geometry.print;
const collection = CONFIG.workstation.VINYL.COLLECTION;
const jacket = CONFIG.workstation.VINYL.JACKET;
const pitch = (sleeve.RACK_WIDTH - catalogue.reduce((sum, album) => sum + album.mm / 1000, 0)) / (count - 1);
const slots = catalogue.map((album, i) => {
  const offset = catalogue.slice(0, i).reduce((sum, item) => sum + item.mm / 1000, 0);
  return {
    x: sleeve.RACK_X + offset + album.mm / 2000 + i * pitch,
    yaw: lerp(sleeve.FIRST_YAW, sleeve.LAST_YAW, i / (count - 1)),
  };
});
const tilt = new Euler(0,0,0,"YXZ");
const focus = new Vector3(), angle = new Quaternion(), turn = new Quaternion();
const foot = new Vector3(), edge = new Vector3();

function turnTo(x: number, y: number, z: number) {
  return turn.setFromEuler(tilt.set(x,y,z));
}

export class Cut {
  readonly center = new Vector3();
  readonly rotation = new Quaternion();
  readonly slot = new Vector3();
  readonly spine = new Vector3();
  slide = 0;
  peek = 0;
  light = 0;
  vinyl = 0;
  raised = 0;
  part = 0;
  spin = 0;
  scale: number;
  shade = 0;
  private distance = 0;
  private comparing = false;
  private tug = 0;
  private retreat = 0;
  constructor(readonly index: number, original = 0) {
    this.scale = catalogue[index].side;
    this.slide = Number(index === original);
    this.slot.set(slots[index].x, sleeve.RACK_Y + (this.scale-standard)*.5, sleeve.RACK_Z + sin(index * 17) * .003);
  }

  update(dt: number, state: Journey, shot: CabinetShot, blocked: boolean) {
    const { selected, hovering, reduced, returning, edition } = state;
    const show = selected === this.index;
    const point = !returning && !state.dragging && hovering === this.index && !state.inspecting;
    const hand = state.sourceSlot >= 0 ? state.sourceSlot : state.dragging ? -1 : hovering;
    const lifting = hand === this.index && state.sourceSlot >= 0;
    const hold = state.sourceSlot >= 0 ? state.reach : 0;
    const aim = show ? blocked ? .16 : 1 - .86 * hold : lifting ? .83 * hold : 0;
    this.slide = reduced ? Number(show) : this.slide + MathUtils.clamp(aim-this.slide,-dt/.32,dt/.43);
    const pair = state.browse;
    this.distance = this.index - state.position;
    this.comparing = state.relay && !reduced;
    if (pair) {
      this.comparing = this.index === pair.left || this.index === pair.right;
      if (this.comparing) this.distance = Number(this.index === pair.right) - pair.travel;
    }
    if (this.comparing) this.slide = 1 - s(abs(this.distance),.482,.976);
    const hintSlot = (state.original + 1) % count;
    const browsing = !returning && !state.inspecting && hand >= 0 && hand !== selected;
    const gap = this.index - (browsing ? hand : hintSlot);
    const spread = browsing ? 1 : state.pullHint;
    this.part = reduced ? 0 : damp(this.part, Math.sign(gap) * exp(-.72 * abs(gap)) * spread, 14, dt);
    const cue = this.index === hintSlot ? state.hint : 0;
    const follow = pair && this.comparing ? s(pair.travel,0,.108) * (1-s(pair.travel,.108,.27)) : 0;
    const tug = show || cue ? max(state.pullHint,follow) : follow;
    this.tug = reduced ? 0 : damp(this.tug,tug,22,dt);
    const fingertip = pair && lifting ? 1 - s(hold,0,.62) : 0;
    this.peek = reduced ? 0 : damp(this.peek, max(+point,cue,fingertip), 16, dt);
    if (edition === "d") {
      const room = gap ? spread : 0;
      const speed = room > this.retreat ? sleeve.RETREAT : sleeve.RELEASE;
      this.retreat = reduced ? 0 : damp(this.retreat, room, speed, dt);
      this.pull(state, shot);
    } else this.fan(state, shot);
    const portrait = state.kinetic ? 1 - s(shot.camera.aspect,.54,1.08) : 1 - s(shot.camera.aspect,.48,.86);
    const raised = s(state.zoom,0,1) * portrait;
    if (show && state.turn) {
      const t = ease(state.turn,0,1);
      const touch = sin(PI*t);
      this.rotation.multiply(turnTo(.043*touch, t * PI, .095*touch));
      this.vinyl *= 1 - .984 * Math.sqrt(touch);
      this.shade *= 1 - touch;
    }
    this.raised = this.vinyl * raised;
    this.vinyl *= 1-raised;
    if (edition === "d" && this.slide > 0 && this.slide < 1 && state.opened === 1) {
      guideSleeve(this,shot.camera,this.comparing && this.distance >= 0);
    }
  }

  shelve(offset: number, peek = 0, dip = 0) {
    const i = this.index;
    const parted = Math.sign(offset) * sleeve.PART * exp(-.24 * abs(offset));
    const yaw = slots[i].yaw - sleeve.PEEK_ANGLE * peek;
    const lean = -.027 - .005 * sin(i * 5.3);
    this.center.copy(this.slot);
    this.center.x += parted * .68;
    this.center.z += sleeve.NEIGHBOUR_LIFT * exp(-abs(offset)*.88);
    this.rotation.setFromEuler(tilt.set(lean, yaw - .007 * dip, .002 * sin(i*5) + geometry.browse.bend * dip));
    return parted;
  }

  private pull(state: Journey, shot: CabinetShot) {
    const { index: i, center, slot, rotation, peek, slide } = this;
    const { side } = catalogue[i];
    const { camera } = shot;
    const { aspect } = camera;
    const narrow = 1 - s(aspect, .66, 1.33);
    const { pointer, opened } = state;
    const zoom = s(state.zoom, 0, 1);
    const open = ease(opened, .23, .95);
    const draw = i === state.inRoom && state.selected === state.inRoom && opened < 1 ? 1 : slide * ease(opened,.47,.94);
    const held = s(draw, .29, 1);
    const close = held * zoom;
    const vertical = 1 - s(aspect,sleeve.STACKED,sleeve.SIDE_BY_SIDE);
    const compact = 1 - s(aspect,sleeve.COMPACT,sleeve.WIDE);
    const firstOnShelf = i !== 0;
    const trim = sleeve.COMPACT_TRIM * compact + (firstOnShelf ? sleeve.EDGE_TRIM : 0);
    const width = min(.603, aspect * (.443 - trim));
    const tall = min(sleeve.PORTRAIT_HEIGHT, aspect * .811);
    const portrait = state.kinetic ? 1 - s(aspect,.54,1.08) : 1 - s(aspect,.48,.86);
    const flip = ease(state.turn,0,1) * Number(i === state.selected);
    const extension = state.kinetic ? print.offset + .31 * sin(PI * portrait) : .563-.06*portrait;
    const spread = state.kinetic ? collection.STAGGER * (catalogue[i].media.length - 1) : 0;
    const gap = extension + spread;
    const diagonalInset = 1 - portrait * (1-portrait) * spread * .76;
    const height = state.kinetic
      ? min(print.height / (1 + portrait * gap), aspect * print.width / (1 + (1-portrait) * gap)) * diagonalInset
      : min(.681, aspect * (.588 + .257*portrait));
    const size = lerp(lerp(width,tall,vertical), height, zoom);
    const inset = firstOnShelf ? sleeve.EDGE_SHIFT * (1 - s(aspect,sleeve.WIDE,1.63)) : 0;
    const thumb = lerp(.266 - sleeve.SHIFT * compact - inset,.463,vertical);
    const reveal = lerp(.135,.070,narrow);
    const offset = this.distance;
    const tension = this.comparing && abs(offset) < 1 ? s(abs(offset),0,.484) * (1-zoom) : 0;
    const top = offset < 0;
    const tiltCard = tension * (top ? 1 : -1);
    const balance = state.kinetic ? gap * .49 : .27;
    const centerU = lerp(thumb, .5 - balance * size / aspect * (1-portrait) * (1 - 2*flip), zoom);
    const stack = stackWeight(aspect);
    const handoff = lerp(top ? .269 : .731, top ? .389 : .612, stack);
    const space = this.retreat * (1-tension) * open * (1-zoom);
    const spanLimit = (firstOnShelf ? sleeve.FIRST_VISIBLE_WIDTH : sleeve.WIDTH) - sleeve.PULL_TRIM * compact;
    const tucked = min(spanLimit * aspect, size);
    const lateral = min(thumb - sleeve.SHIFT, sleeve.GUTTER + spanLimit - tucked / (2 * aspect));
    const u = lerp(centerU,handoff,tension) + (lateral-thumb) * space * (1-vertical);
    const turnArc = sin(PI*flip);
    const up = state.kinetic ? .46 + .49*gap*height*portrait * (1-turnArc) : .466+.12*portrait;
    const stackY = lerp(.578,sleeve.PORTRAIT_Y,s(aspect,.54,.91));
    const restY = lerp(lerp(.469 + .109 * narrow,stackY,compact),up,zoom);
    const v = lerp(restY,lerp(top ? .462 : .477,top ? .659 : .345,stack),tension) + sleeve.DROP * space * vertical;
    const framed = lerp(size,lerp(tucked,size*sleeve.PORTRAIT_SCALE,vertical),space);
    const selected = i === state.selected;
    const unfolding = selected ? ease(state.openAmount,.16,.89) * ease(state.sheetAmount,0,1) : 0;
    const page = unfolding ? leaves(catalogue[i],state.volume)[state.page] : undefined;
    const book = page?.right;
    const pageWidth = book ? 2 : page?.poster === "landscape" ? 1.5 : page?.poster === "portrait" ? 2/3 : 1;
    const pageSize = min(collection.FOLD_HEIGHT,aspect*collection.BOOK_WIDTH/pageWidth);
    const pageX = book ? .5 + .5 * pageSize / aspect : .5;
    const leafArc = page ? sin(PI * ease(state.openAmount,.26,1) * ease(state.sheetAmount,0,1)) : 0;
    const reach = turnArc * .5 + leafArc * (page?.hinged ? 1 : page?.poster ? .84 : .45);
    const projected = lerp(framed * (1-tiltCard*.056*narrow),pageSize,unfolding);
    const distance = side/(standard*projected) + 2 * reach * Math.tan(MathUtils.degToRad(camera.fov)*.5);
    atFrame(focus, camera, lerp(u,pageX,unfolding),lerp(v,collection.BASELINE,unfolding),1/distance);
    const hover = state.relay ? 0 : (1-zoom) * peek;
    const gesture = this.tug * (1-zoom);
    const give = gesture * held;
    const dip = gesture * (1-s(draw,.05,.255));
    focus.x -= (.007 + .009*narrow) * give;
    focus.y -= .021 * give;
    const shift = s(draw,0,.49);
    const parted = this.shelve(offset,peek,dip);
    center.z += sleeve.PROBE * hover + geometry.browse.extension * dip;
    center.z += .04 * s(state.intent,0,1) * exp(-offset*offset * 3);
    center.z = lerp(center.z,sleeve.DRAW_Z,shift);
    center.x += sleeve.SPREAD * this.part - (center.z-slot.z) / Math.tan(slots[i].yaw);
    center.y += .011 * shift + .003 * hover;
    this.spine.copy(slot);
    this.spine.x += parted;
    this.spine.z += .157;
    if (state.kinetic) {
      const neutral = slots[i].yaw;
      const frontEdge = .5 * side * Math.cos(neutral);
      this.spine.x += pitch * .45 - frontEdge;
      this.spine.z = slot.z + .5 * side * Math.sin(neutral);
    }
    this.spine.project(camera);
    center.lerp(focus, held);
    center.y += sin(PI * held) * (.02+.039*narrow);
    center.z += sin(PI * held) * .018;
    const facing = s(draw, .245, .989);
    if (dip > .0001) {
      foot.set(0,-side*.5,0).applyQuaternion(rotation);
      edge.set(1,0,0).applyQuaternion(rotation);
      const pivot = MathUtils.clamp((geometry.shelf.depth-center.z-foot.z)/edge.z,-side*.5,side*.5);
      const level = geometry.shelf.surface + .0015 + .003 * hover + .011 * shift;
      center.y = lerp(center.y,level-foot.y-edge.y*pivot,s(dip,0,.05));
    }
    const leverage = 1 / (1 + spread * 1.64);
    const pitchRange = state.kinetic ? lerp(.117,jacket.TILT_X*leverage,close) : .117-close*.036;
    const yawRange = state.kinetic ? lerp(.157,jacket.TILT_Y*leverage,close) : .157-close*.064;
    angle.copy(camera.quaternion).multiply(turnTo(
      -.053 - pointer.y * pitchRange + close * .031,
      -.092 + pointer.x * yawRange + close * .069 + tiltCard * .15 + sleeve.TURN * space * (1-vertical),
      (.058 + .035 * pointer.x) * (1-tension) - .037 * close + tiltCard * (.057 + .088*narrow) + .048 * give));
    if (unfolding) angle.slerp(camera.quaternion,.85*unfolding);
    rotation.slerp(angle, facing);
    if (state.kinetic && state.returning && !state.changing && i === state.original && i !== state.selected) {
      const t = 1 - opened;
      const draw = ease(t,.11,.405);
      const across = ease(t,.36,.61);
      const home = ease(t,.59,.8);
      center.z = lerp(center.z,.474,draw);
      center.y += .011 * draw;
      center.x = lerp(center.x,shot.sleeve.x + .028,across);
      center.y = lerp(center.y,shot.sleeve.y,across);
      center.lerp(shot.sleeve,home);
      rotation.slerp(shot.orientation,across);
    } else if (i === state.inRoom && opened < 1) {
      center.lerp(shot.sleeve, 1-open);
      center.y += (.046 + .042*narrow) * sin(open * PI);
      const clearance = state.kinetic ? .16 * (1-open) ** 2 : 0;
      center.z += (.146 + clearance) * sin(open * PI);
      rotation.slerp(shot.orientation,1-open);
    }
    const available = s(draw,.57,1);
    this.spin = -.36 * available;
    const dieCut = catalogue[i].format === "window" || catalogue[i].format === "twin";
    const expose = selected ? ease(state.exchange,0,1) * (1-ease(state.openAmount,0,.32)) : 1-zoom;
    this.vinyl = expose * available * open * lerp(dieCut ? 0 : reveal,extension,zoom) * (1-tension) * (1-sleeve.TUCK*space);
    const span = max(min(.278,aspect * sleeve.PAIR_WIDTH), (1 - 2*lerp(.269,.389,stack)) * aspect * .86);
    this.scale = side * (1 - .014 * held * state.intent - .027 * give) * lerp(1, min(.968,span/size), tension*held);
    this.light = lerp(i === state.inRoom ? deskLight : shelfLight, (.088 + .46 * peek) * (1-zoom) + .916 * s(draw,.06,.86), open);
    this.shade = held * open * .81;
  }

  private fan(state: Journey, shot: CabinetShot) {
    const { position, pointer, velocity, opened } = state;
    const { index: i, center, rotation, peek } = this;
    const { camera } = shot, { aspect } = camera;
    const portrait = 1 - s(aspect, .58, 1.2);
    const d = i - position;
    const distance = abs(d);
    const peak = exp(-distance*distance*4.3);
    const wing = 1 - exp(-distance * .41);
    const sign = Math.sign(d);
    const swing = sign * wing;
    const delay = 7 * Math.abs(i-state.inRoom) / (count - 1);
    const open = ease(opened, .205 + delay*.024, .79 + delay*.029);
    const zoom = s(state.zoom,0,1);
    const active = s(peak, .10, 1);
    const advance = position / (count-1);
    const leaf = peek * (1 - active) * (1 - zoom);
    const breathe = (1-zoom) * (1-state.intent*.035);
    const width = min(.63, aspect * lerp(.43,.825,portrait));
    const tall = 1 - s(aspect,.48,.86);
    const flip = ease(state.turn,0,1) * Number(i === state.selected);
    const height = lerp(width * (1 - wing * .40 + .05 * leaf), min(.685,aspect*(.59+.255*tall)) * (1 - .31*wing),zoom);
    const hub = lerp(.33, .661, advance) * (1-portrait) + (.458 + advance*.054) * portrait;
    const hand = (pointer.x*.014 - velocity*.007) * breathe * (1 - wing);
    const u = (hub + hand + swing * (.455 - .222*portrait) + sign*leaf*.025);
    const v = .443 + wing*.087 - .038*leaf + .06*portrait + pointer.y*.009 + swing*.036;
    const centerX = .5 - .27 * height / aspect * (1-tall) * (1-2*flip)*peak;
    const pulled = lerp(u,centerX + sign * s(distance,0,1) * (.931 + .192*portrait), zoom);
    const y = lerp(v + portrait * (.038 * distance - .24 * wing),.463 + .12*tall + sign*wing*.168, zoom);
    atFrame(focus,camera,pulled,y,height);
    const swingZ = -swing * (.497 + .36 * portrait);
    const roll = (-.056 + swingZ - .025 * velocity + leaf * sign * .085) * (1-zoom);
    angle.copy(camera.quaternion).multiply(turnTo(-.06 - pointer.y * (.094*peak + .012),
      (-.093 - .63*swing + .17*pointer.x*peak - .074*leaf)*(1-zoom) + .138*pointer.x*zoom, roll));
    if (i !== state.inRoom) {
      center.copy(shot.sleeve);
      center.x -= .006 * (1+7*i/(count-1));
      center.y -= .012;
      rotation.copy(shot.orientation);
    } else {
      center.copy(shot.sleeve);
      rotation.copy(shot.orientation);
    }
    center.lerp(focus,open);
    const air = sin(open*PI);
    center.y += air * (.193 + .126 * i / (count-1));
    center.x -= air * (.066 + .147 * i / (count-1));
    rotation.slerp(angle,open);
    this.scale = catalogue[i].side * (1 - .024 * active * state.intent) * (i === state.inRoom ? 1 : lerp(.20,1,s(open,0,.39)));
    this.vinyl = s(open,.59,1) * s(peak,.04,.99) * lerp(.106,.56-tall*.058,zoom);
    this.spin = -open*.56 + d*.454;
    this.light = .19 + .81 * open * (.66 + .34*peak + .165*leaf);
    this.shade = open * (.65 + peak*.29);
    this.spine.copy(center).project(camera);
  }
}

const sight = new Vector3();
const axis = new Vector3();
const ray = new Vector3();

const inverse = new Quaternion();

function stackWeight(aspect: number) {
  return 1 - s(aspect,.7,1);
}

function extent(cut: Cut, normal: Vector3) {
  const { x, y, z } = axis.copy(normal).applyQuaternion(inverse.copy(cut.rotation).conjugate());
  return cut.scale * ((.5 + cut.vinyl) * abs(x) + (.5 + cut.raised) * abs(y) + .5 * catalogue[cut.index].depth * abs(z));
}

function guideSleeve(cut: Cut, camera: CabinetShot["camera"], fromRight: boolean) {
  const stack = fromRight ? stackWeight(camera.aspect) : 1;
  const edgeX = (1 - 2 * sleeve.MARGIN) / camera.projectionMatrix.elements[0];
  ray.copy(cut.center).sub(camera.position);
  edge.set(1,0,-edgeX * stack).applyQuaternion(camera.quaternion);
  const left = ray.dot(edge) - extent(cut,edge);
  edge.set(1,0,edgeX).applyQuaternion(camera.quaternion);
  const right = ray.dot(edge) + extent(cut,edge);
  const unfold = s(cut.slide,0,sleeve.GUIDE_IN) * (1-s(cut.slide,sleeve.GUIDE_OUT,1));
  edge.set(1,0,0).applyQuaternion(camera.quaternion);
  cut.center.addScaledVector(edge,min(max(-left,0),-right) * unfold);
}

const lifted: Cut[] = [];

export function separate(cuts: readonly Cut[], eye: CabinetShot["camera"], state: Journey) {
  if (state.edition !== "d" || state.changing || state.opened <= CONFIG.workstation.VINYL.SHELF_HANDOFF) return;
  eye.getWorldDirection(sight);
  let nearest = Infinity;
  for (const cut of cuts) {
    if (cut.slide > 0) lifted.push(cut);
    else nearest = min(nearest, ray.copy(cut.center).sub(eye.position).dot(sight) - extent(cut,sight));
  }
  if (lifted.length > 1) lifted.sort((a,b) => a.slide-b.slide);
  for (const cut of lifted) {
    const depth = ray.copy(cut.center).sub(eye.position).dot(sight);
    const reach = extent(cut,sight);
    const limit = nearest - sleeve.CLEARANCE;
    const factor = limit > 0 && depth + reach > limit ? limit / (depth + reach) : 1;
    if (factor < 1) {
      cut.center.lerp(eye.position,1-factor);
      cut.scale *= factor;
    }
    nearest = min(nearest,(depth-reach)*factor);
  }
  lifted.length = 0;
}

export function approachSlot(cuts: readonly Cut[], x: number, y: number, aspect: number) {
  let nearest = -1;
  let gap = Infinity;
  for (const cut of cuts) {
    if (cut.slide > .5) continue;
    const touch = cut.spine;
    const du = Math.abs(touch.x - x);
    const scale = min(1, aspect);
    if (du * aspect < .084 * scale && Math.abs(y-touch.y) < .49 * max(.51,scale) && du < gap) {
      gap = du;
      nearest = cut.index;
    }
  }
  return nearest;
}
