import {
  Box3, Group, MathUtils, OrthographicCamera, PCFShadowMap, Plane, Raycaster, Vector2, Vector3, WebGLRenderer,
} from "three";
import { PARK_BUILDER as config } from "@/config/parkBuilder";
import { CONFIG } from "@/config/constants";
import { KLODZKO } from "@/config/skateKlodzko";
import { SKATE_PIPE } from "@/config/skatePipe";
import { emptyPlan, isDeck, makeItem, measure, nextId, type Piece, type Item, type Plan } from "@/lib/skate/blueprint";
import { deckFront } from "@/lib/skate/klodzkoPlan";
import { marker, sheet } from "./export";
import { disposeModel, pieceShape } from "./pieces";
import { buildSite } from "./site";

const { view, zoom, colors } = config;
const { origin, bounds, unit } = KLODZKO;
const { CABINET_POSITION, CABINET_SIZE } = CONFIG.workstation;
const left = Math.min(bounds.left, CABINET_POSITION.x - CABINET_SIZE.x / 2);
const front = deckFront(bounds.left);
const span = (bounds.right - left) / unit;
const depth = (front - bounds.back) / unit;
const orbitDepth = depth * Math.cos(view.yaw) + span * Math.abs(Math.sin(view.yaw));
const orbitHeight = Math.max(view.span3D, orbitDepth * Math.sin(view.pitch) + 2 * view.height3D * Math.cos(view.pitch));
const focus = new Vector3(((left + bounds.right) / 2 - origin.x) / unit, view.height3D, ((bounds.back + front) / 2 - origin.z) / unit);
const plane = new Plane(new Vector3(0, 1, 0), 0);
type Entry = { item: Item; node: Group; screen: Vector2 };
export type Mode = "3d" | "top" | "side";
export type Frame = { zoom: number; mode: Mode; scale: number; yaw: number };

export class Viewport {
  private renderer: WebGLRenderer;
  private site;
  private lens = new OrthographicCamera(-1, 1, 1, -1, .05, 380);
  private aim = focus.clone();
  private yaw: number = view.yaw;
  private pitch: number = view.pitch;
  private mode: Mode = "3d";
  private scale = 1;
  private span = 1;
  private width = 1;
  private height = 1;
  private ratio = 1;
  private ctx;
  private ray = new Raycaster();
  private nodes = new Map<number, Entry>();
  private selected: number | null = null;
  private plan = emptyPlan;
  private initialFrame = true;
  private observer;
  private pending = 0;
  private closed = false;

  constructor(readonly canvas: HTMLCanvasElement, marks: HTMLCanvasElement, private onFrame: (frame: Frame) => void,
    separateBowl = false) {
    this.ctx = marks.getContext("2d")!;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.site = buildSite(() => this.redraw(), separateBowl);
    this.site.setBase(true);
    this.site.alignGrid(false);
    this.resize();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
  }

  private resize() {
    this.width = Math.max(1, this.canvas.clientWidth);
    this.height = Math.max(1, this.canvas.clientHeight);
    this.ratio = Math.min(2, window.devicePixelRatio || 1);
    this.size(this.ratio);
    this.frame();
  }

  private size(ratio: number) {
    this.renderer.setDrawingBufferSize(this.width, this.height, ratio);
    this.ctx.canvas.width = this.canvas.width;
    this.ctx.canvas.height = this.canvas.height;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  private frame() {
    const { width, height, lens, mode } = this;
    const top = mode === "top", side = mode === "side";
    const yaw = mode === "3d" ? this.yaw : 0;
    const pitch = top ? Math.PI / 2 : side ? 0 : this.pitch;
    const w = span + (mode === "3d" ? view.orbitMargin : 0);
    const h = top ? depth : side ? 22 : orbitHeight;
    const padding = Math.min(height * .22, 104);
    const fit = Math.max(w / (width * view.padding), h / (height - padding));
    this.span = fit / this.scale;
    lens.left = -width * this.span / 2;
    lens.right = -lens.left;
    lens.top = height * this.span / 2;
    lens.bottom = -lens.top;
    lens.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    lens.position.multiplyScalar(155).add(this.aim);
    lens.up.set(0, top ? 0 : 1, top ? -1 : 0);
    lens.lookAt(this.aim);
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
    this.onFrame({ zoom: Math.round(this.scale * 100), mode, scale: 1 / this.span, yaw });
    this.redraw();
  }

  fit(mode = this.mode) {
    this.aim.copy(focus);
    this.yaw = view.yaw;
    this.pitch = view.pitch;
    this.mode = mode;
    const side = mode === "side";
    if (side) this.aim.y = 8.5;
    this.site.alignGrid(side);
    this.scale = 1;
    this.frame();
    const halfWidth = this.width * view.padding * this.span / 2;
    const halfHeight = Math.max(this.height * .28, this.height / 2 - 80) * this.span;
    const min = new Vector3(-halfWidth, -halfHeight, 0);
    const max = new Vector3(halfWidth, halfHeight, 0);
    const extent = new Box3(min, max);
    const bounds = new Box3();
    for (const { item, node } of this.nodes.values()) {
      if (!item.id) continue;
      bounds.setFromObject(node).expandByPoint(node.position).applyMatrix4(this.lens.matrixWorldInverse);
      bounds.max.y += this.span * 40;
      extent.union(bounds);
    }
    const ratio = Math.min(2 * halfWidth / (max.x - min.x), 2 * halfHeight / (max.y - min.y));
    if (ratio >= 1) return;
    this.scale = Math.max(zoom.min, ratio);
    const delta = new Vector3((min.x + max.x) / 2, (min.y + max.y) / 2, 0);
    this.aim.add(delta.applyQuaternion(this.lens.quaternion));
    this.frame();
  }

  locate(item: Item) {
    this.aim.set(item.x, this.elevation(item) + (isDeck(item.type) ? 0 : item.height / 2), item.z);
    this.scale = MathUtils.clamp(26 / Math.max(4, item.width, item.height, item.depth), 1.25, 4);
    this.frame();
  }

  private point(x: number, y: number) {
    const bounds = this.canvas.getBoundingClientRect();
    return new Vector2(x - bounds.left, y - bounds.top);
  }

  inside(x: number, y: number) {
    const p = this.point(x, y);
    return p.x >= 0 && p.x < this.width && p.y >= 0 && p.y < this.height;
  }

  private cast(x: number, y: number) {
    const p = this.point(x, y);
    this.ray.setFromCamera(p.set(p.x / this.width * 2 - 1, 1 - p.y / this.height * 2), this.lens);
  }

  placeBowl(x: number, z: number, degrees: number) {
    const { pivot } = this.site;
    pivot.position.set(origin.x + x * unit, 0, origin.z + z * unit);
    pivot.rotation.y = SKATE_PIPE.clockwise - MathUtils.degToRad(degrees);
    pivot.updateWorldMatrix(true, true);
    this.renderer.shadowMap.needsUpdate = true;
    this.redraw();
  }

  onBowl(x: number, y: number) {
    this.cast(x, y);
    return this.ray.intersectObject(this.site.pivot).length > 0;
  }

  atDeck(x: number, y: number) {
    return this.position(x, y, 0);
  }

  elevation(item: Item) {
    return item.lift + (item.basis === "desk" ? 0 : this.site.level(item.x, item.z));
  }

  place(type: Piece, x: number, y: number, snap: boolean) {
    const p = this.position(x, y);
    const item = makeItem(type, 0, p.x, p.z, snap);
    if (this.mode === "side") {
      item.basis = "desk";
      item.lift = measure("lift", p.y, snap);
    } else {
      const plates = Array.from(this.nodes.values()).filter(e => e.item.id && isDeck(e.item.type));
      const [hit] = this.ray.intersectObjects(plates.map(entry => entry.node));
      const support = plates.find(entry => entry.node === hit?.object.parent);
      const upper = this.site.upperLevel(item.x, item.z);
      if (support && hit.point.y >= p.y - .01) {
        item.x = measure("x", hit.point.x, snap);
        item.z = measure("z", hit.point.z, snap);
        item.basis = "desk";
        item.lift = measure("lift", this.elevation(support.item));
      } else if (upper !== undefined && p.y >= KLODZKO.gallery.height - .01) {
        item.basis = "desk";
        item.lift = measure("lift", upper);
      }
    }
    return item;
  }

  move(item: Item, dx: number, dy: number, snap: boolean, vertical: boolean) {
    const side = this.mode === "side";
    const step = this.span;
    if (side || vertical) {
      return { ...item, basis: "desk" as const, x: side ? measure("x", item.x + dx * step, snap) : item.x,
        lift: measure("lift", this.elevation(item) - dy * step, snap) };
    }
    const a = this.mode === "top" ? 0 : this.yaw;
    const u = dx * step, v = dy * step / (this.mode === "top" ? 1 : Math.sin(this.pitch));
    return { ...item, x: measure("x", item.x + u * Math.cos(a) + v * Math.sin(a), snap),
      z: measure("z", item.z + v * Math.cos(a) - u * Math.sin(a), snap) };
  }

  private position(x: number, y: number, elevation?: number) {
    this.cast(x, y);
    if (this.mode === "side") return this.ray.ray.origin.clone().setZ(this.aim.z);
    if (elevation === undefined) {
      for (const hit of this.ray.intersectObject(this.site.model)) {
        if (hit.object.visible && hit.object.parent?.visible && hit.object.parent.parent?.visible) return hit.point;
      }
    }
    plane.constant = -(elevation ?? 0);
    return this.ray.ray.intersectPlane(plane, new Vector3()) ?? this.aim.clone();
  }

  pick(x: number, y: number) {
    const p = this.point(x, y);
    const entries = Array.from(this.nodes.values()).reverse().filter(e => e.item.id);
    for (const entry of entries) if (p.distanceTo(entry.screen) <= 17) return entry;
    this.cast(x, y);
    const [hit] = this.ray.intersectObjects(entries.map(entry => entry.node));
    if (hit) return entries.find(entry => hit.object.parent === entry.node);
  }

  orbit(dx: number, dy: number) {
    if (this.mode !== "3d") return this.pan(dx, dy);
    this.yaw -= dx * view.orbit;
    this.pitch = MathUtils.clamp(this.pitch + dy * view.orbit, view.min, view.max);
    this.frame();
  }

  pan(dx: number, dy: number) {
    if (this.mode === "side") {
      this.aim.x -= dx * this.span;
      this.aim.y += dy * this.span;
      return this.frame();
    }
    const angle = this.mode === "top" ? 0 : this.yaw;
    const u = -dx * this.span, v = -dy * this.span / (this.mode === "top" ? 1 : Math.sin(this.pitch));
    this.aim.x += u * Math.cos(angle) + v * Math.sin(angle);
    this.aim.z += v * Math.cos(angle) - u * Math.sin(angle);
    this.frame();
  }

  zoomBy(factor: number, x?: number, y?: number) {
    const next = MathUtils.clamp(this.scale * factor, zoom.min, zoom.max);
    if (x !== undefined && y !== undefined) {
      const cursor = this.position(x, y, this.aim.y);
      this.aim.lerp(cursor, 1 - this.scale / next);
    }
    this.scale = next;
    this.frame();
  }

  set(plan: Plan, selected: number | null, grid: boolean, upper: boolean) {
    this.selected = selected;
    this.site.grid.visible = grid;
    this.site.setBase(plan.base === "klodzko");
    if (this.site.upper.visible !== upper) {
      this.site.upper.visible = upper;
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.site.model.updateMatrixWorld();
    for (const id of this.nodes.keys()) if (!plan.items.some(item => item.id === id)) this.remove(id);
    for (const item of plan.items) {
      if (this.nodes.get(item.id)?.item !== item || this.plan.base !== plan.base) this.preview(item);
    }
    if (this.plan.base !== plan.base) this.renderer.shadowMap.needsUpdate = true;
    if (this.initialFrame && plan.items.length) this.fit();
    this.initialFrame = false;
    this.plan = plan;
    this.redraw();
  }

  remove(id: number) {
    const entry = this.nodes.get(id);
    if (!entry) return;
    this.site.scene.remove(entry.node);
    disposeModel(entry.node);
    this.nodes.delete(id);
    this.renderer.shadowMap.needsUpdate = true;
    this.redraw();
  }

  preview(item: Item) {
    let entry = this.nodes.get(item.id);
    const prev = entry?.item;
    if (!entry || !prev || prev.type !== item.type || prev.width !== item.width || prev.height !== item.height || prev.depth !== item.depth) {
      this.remove(item.id);
      const node = pieceShape(item, this.site.paint);
      this.site.scene.add(node);
      entry = { item, node, screen: new Vector2() };
      this.nodes.set(item.id, entry);
    }
    entry.item = item;
    entry.node.position.set(item.x, this.elevation(item) + .008, item.z);
    entry.node.rotation.y = -item.rotation * Math.PI / 180;
    entry.node.updateMatrixWorld();
    this.renderer.shadowMap.needsUpdate = true;
    this.redraw();
  }

  private screen(point: Vector3) {
    point.project(this.lens);
    return new Vector2((1 + point.x) * this.width / 2, (1 - point.y) * this.height / 2);
  }

  private outline({ item, node }: Entry) {
    const { ctx } = this;
    const x = item.width / 2 + .12, z = item.depth / 2 + .12;
    const side = this.mode === "side";
    const size = side ? Math.max(item.height, .06) : z;
    const spread = x * Math.abs(Math.cos(node.rotation.y)) + z * Math.abs(Math.sin(node.rotation.y));
    const min = isDeck(item.type) ? -size : 0;
    const corners = [[-x, -size], [x, -size], [x, size], [-x, size]].map(([u, v]) =>
      this.screen(side ? new Vector3(item.x + Math.sign(u) * spread, node.position.y + min + (v + size) / 2, item.z)
        : node.localToWorld(new Vector3(u, .018, v))));
    ctx.beginPath();
    for (const p of corners) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 1.75;
    ctx.stroke();
    for (const p of corners) {
      ctx.fillStyle = colors.ink;
      ctx.fillRect(p.x - 3.5, p.y - 3.5, 7, 7);
      ctx.fillStyle = colors.accent;
      ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
    }
  }

  private levels() {
    const { ctx, width, height, span } = this;
    const zero = this.screen(new Vector3()).y;
    ctx.save();
    ctx.font = "11px ui-monospace, monospace";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 1;
    const step = span > .15 ? 10 : span > .06 ? 5 : span > .02 ? 2 : 1;
    for (let h = Math.ceil((zero - height) * span / step) * step; h <= zero * span; h += step) {
      const y = Math.round(zero - h / span) + .5;
      if (y < 70 || y > height - 58) continue;
      ctx.fillStyle = h ? "#a2aab0" : "#f2f4f4";
      ctx.fillText(h ? h + " m" : "Blat  0 m", 17, y);
      ctx.strokeStyle = h ? "#a2aab035" : "#d9e3ea80";
      ctx.beginPath();
      ctx.moveTo(h ? 57 : 91, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    const { ceiling, wall, deckEnd } = KLODZKO.alcove;
    const a = this.screen(new Vector3(wall, ceiling / unit, 0));
    const b = this.screen(new Vector3(deckEnd, ceiling / unit, 0));
    if (a.y > 64 && this.plan.base === "klodzko") {
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = "#ecead6";
      ctx.fillStyle = "#ecead6";
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText("Sufit " + (ceiling / unit).toFixed(2).replace(".", ",") + " m", Math.min(b.x, width - 18), a.y - 12);
    }
    ctx.restore();
  }

  private liftGuide(entry: Entry) {
    const { ctx } = this;
    const { x, y, z } = entry.node.position;
    if (Math.abs(y) < .02 || this.mode === "top") return;
    const a = this.screen(new Vector3(x, y, z));
    const b = this.screen(new Vector3(x, 0, z));
    ctx.save();
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    if (Math.abs(a.y - b.y) > 27) {
      const text = this.elevation(entry.item).toFixed(2).replace(".", ",") + " m";
      ctx.font = "bold 11px ui-monospace, monospace";
      const top = (a.y + b.y) / 2;
      ctx.fillStyle = colors.ink;
      ctx.fillRect(a.x + 5, top - 10, ctx.measureText(text).width + 12, 20);
      ctx.fillStyle = colors.accent;
      ctx.fillText(text, a.x + 11, top + 4);
    }
    ctx.restore();
  }

  private draw(clean = false) {
    const { ctx, renderer, site } = this;
    renderer.render(site.scene, this.lens);
    ctx.clearRect(0, 0, this.width, this.height);
    if (site.grid.visible && this.mode === "side") this.levels();
    const occupied: Vector2[] = [];
    for (const entry of this.nodes.values()) {
      const { item, node } = entry;
      const active = !clean && (item.id === this.selected || !item.id);
      if (active) {
        this.liftGuide(entry);
        if (item.type !== "note") this.outline(entry);
      }
      const { type, depth, height } = item;
      const back = type === "quarter" ? .36 : type === "mini" || type === "bowl" || type === "stairs" || type === "bank" ? .43 : 0;
      const p = this.screen(node.localToWorld(new Vector3(0, isDeck(type) ? 0 : height, -depth * back)));
      const pin = entry.screen.set(p.x, p.y - 26);
      for (let i = 1; i < 80 && occupied.some(prev => pin.distanceToSquared(prev) < 27 ** 2); i++) {
        const radius = 30 * Math.ceil(i / 8), angle = i * Math.PI / 4;
        pin.set(p.x + Math.cos(angle) * radius, p.y - 26 - Math.sin(angle) * radius);
      }
      occupied.push(pin);
      marker(ctx, item.id || nextId(this.plan), p, pin, active);
    }
  }

  private redraw() {
    if (!this.pending && !this.closed) this.pending = requestAnimationFrame(() => {
      this.pending = 0;
      this.draw();
    });
  }

  png() {
    this.remove(0);
    const quality = Math.max(this.ratio, Math.min(2160 / this.width, 2900 / this.height));
    try {
      this.size(quality);
      this.draw(true);
      return sheet(this.plan, this.canvas, this.ctx.canvas, this.mode);
    } finally {
      this.size(this.ratio);
      this.redraw();
    }
  }

  destroy() {
    this.closed = true;
    cancelAnimationFrame(this.pending);
    this.observer.disconnect();
    this.site.sunlight.shadow.dispose();
    disposeModel(this.site.scene, true);
    this.renderer.dispose();
  }
}
