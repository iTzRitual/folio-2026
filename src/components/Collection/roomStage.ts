import {
  CircleGeometry, Color, Group, MathUtils, Mesh, PlaneGeometry, Raycaster, Scene, Vector2, Vector3,
  type Camera, type WebGLRenderer,
} from "three";
import { CONFIG } from "@/config/constants";
import { CabinetShot } from "./CabinetShot";
import { catalogue, inFront } from "./catalogue";
import { approachSlot, Cut, separate } from "./choreography";
import { jacketForms } from "./jacketGeometry";
import type { Journey } from "./journey";
import { shadow } from "./materials";
import { printCache } from "./printCache";
import { placeSleeveShadow, recordKit } from "./recordKit";
import { SetDown } from "./SetDown";
import { shelfProof } from "./physicalShelf";
import { nearDiscRim, ShelfPicking } from "./shelfPicking";
import { shelfShadows } from "./shelfShadows";
import { viewfinder } from "./viewfinder";

const { smoothstep } = MathUtils;

export function stage(gl: WebGLRenderer, state: Journey) {
  const shot = new CabinetShot(state);
  const { camera } = shot;
  const finder = viewfinder(gl, state);
  const scene = new Scene();
  const prints = printCache();
  const forms = jacketForms();
  const platter = new CircleGeometry(1,144);
  const square = new PlaneGeometry(1.47,1.47);
  const ray = new Raycaster();
  const shelf = state.kinetic && state.edition === "d" ? new ShelfPicking() : null;
  const shift = new Vector3();
  const cuts = catalogue.map((_,i) => new Cut(i,state.original));
  const move = new SetDown();
  const reflection = new Vector2();

  const rack = catalogue.map((album,i) => {
    const rest = new Cut(i);
    rest.shelve(i-state.original);
    const proof = shelfProof(album);
    const kit = recordKit(i,forms,platter,reflection,prints,proof.texture);
    const { group } = kit;
    const cast = new Mesh(square,shadow());
    const hue = new Color(album.color).convertLinearToSRGB();
    cast.position.set(.03,-.061,0);
    group.add(cast);
    scene.add(group);
    return { proof, group, rest, cut: cuts[i], cast, kit, hue };
  });
  const shade = state.edition === "d" ? shelfShadows(cuts) : null;
  if (shade) scene.add(shade.mesh);
  const targets = rack.flatMap(r => r.kit.targets);
  finder.focus.visible = false;
  scene.add(finder.backdrop, finder.focus,shot.joinery);
  let fixed = false;
  let captured = false;
  let liveShelf = false;
  let disposed = false;
  let quiet = 0;
  let elapsed = 0;
  let valid = false;
  let onFilm = -1;
  let lastX = 0, lastY = 0, lastZoom = -1, lastTurn = -1, lastHover = -1;
  const { controls } = finder;

  let compiled = false;
  let revision = 0;
  let lastDetail = -1;

  function warm(room: Group) {
    if (disposed) return;
    if (!compiled) {
      const previous = gl.getRenderTarget();
      try {
        shot.prepare(room);
        gl.setRenderTarget(finder.image);
        gl.compile(scene,camera);
        gl.setRenderTarget(null);
        gl.compile(finder.present,camera,scene);
      } finally {
        gl.setRenderTarget(previous);
      }
      compiled = true;
    }
    const next = prints.update(gl,state);
    if (next !== revision) quiet = 0;
    revision = next;
  }

  function hovered() {
    state.disc = state.hitVolume = -1;
    if (!captured || state.returning) return -2;
    const inspecting = state.kinetic && state.inspecting;
    if (inspecting && (state.movingPrint || state.flipping)) return -2;
    if (state.browse && state.dragged && state.reach >= .08) return state.sourceSlot;
    ray.setFromCamera(state.cursor,camera);
    const fixedSlots = shelf && !state.inspecting && state.opened === 1;
    if (fixedSlots) {
      const slot = shelf.hit(ray.ray,state.cursor,camera,state.selected);
      if (slot >= 0) return slot;
    }
    const surfaces = fixedSlots || state.inspecting ? rack[state.selected].kit.targets : targets;
    const hits = ray.intersectObjects(surfaces,false);
    const hit = hits.find(h => h.object.visible && h.object.parent?.visible &&
      (!state.inspecting || h.object.userData.album === state.selected));
    if (hit) {
      const i = Number(hit.object.userData.album);
      if (hit.object.userData.volume !== undefined) {
        state.disc = i;
        state.hitVolume = hit.object.userData.volume;
      }
      return i;
    }
    if (inspecting && !state.spreading) {
      const { discs } = rack[state.selected].kit;
      const last = (state.volume + discs.length - 1) % discs.length;
      const outer = discs[last];
      if (discs.length > 1 && outer.visible && outer.parent?.visible && nearDiscRim(ray.ray,outer.matrixWorld)) {
        state.disc = state.selected;
        state.hitVolume = last;
        return state.selected;
      }
    }
    return !fixedSlots && state.edition === "d" && !state.inspecting
      ? approachSlot(cuts, state.cursor.x, state.cursor.y, camera.aspect) : -1;
  }

  state.assign(() => {
    const { selected, deck } = state;
    if (!deck || !captured) return false;
    const { kit } = rack[selected];
    const record = kit.take(state);
    if (!record) return false;
    deck.replace(record);
    move.take(kit.discs[state.volume],scene,state);
    state.swap();
    return true;
  });

  function shoot(main: Camera, room: Group, delta: number) {
    if (disposed) return;
    elapsed += delta;
    warm(room);
    const available = !!prints.get(state.original,"front");
    state.prepared = state.prepared || available || elapsed > 1.8;
    state.update(delta);
    valid = false;
    if (state.opened <= 0) {
      inFront.delete(gl);
      if (state.closing) shot.release();
      return;
    }
    const freeze = !state.returning && state.opened === 1;
    const changed = finder.resized();
    if (changed || !freeze) {
      fixed = false;
      inFront.delete(gl);
    }
    liveShelf = state.opened < CONFIG.workstation.VINYL.SHELF_HANDOFF && (state.kinetic || !captured && !available);
    if (!shot.update(main,room,move,liveShelf)) {
      state.leave();
      return;
    }
    const stable = fixed && freeze && !state.manual && !state.dragging && !state.browse && !state.pullHint && state.position === state.target &&
      state.turn === lastTurn && state.hovering === lastHover &&
      state.selected === onFilm && state.zoom === lastZoom && !state.movingPrint && state.detail() === lastDetail &&
      (state.reduced || !rack[state.selected].kit.flowing()) &&
      Math.hypot(lastX-state.pointer.x,lastY-state.pointer.y) < .00018;
    lastDetail = state.detail();
    lastX = state.pointer.x;
    lastY = state.pointer.y;
    lastZoom = state.zoom;
    lastTurn = state.turn;
    lastHover = state.hovering;
    onFilm = state.selected;
    quiet = stable ? quiet + delta : 0;
    valid = true;
  }

  function place(dt: number) {
    const { selected, reduced, opened, zoom } = state;
    const motion = state.kinetic ? smoothstep(opened,.23,.47) : 1;
    reflection.copy(state.pointer).multiplyScalar(motion);
    const blocked = cuts.some(cut => cut.index !== selected && cut.slide > .63);
    for (const { cut, rest } of rack) {
      cut.update(dt,state,shot,blocked);
      if (state.changing && selected === cut.index) move.file(cut,state,shot);
      else if (motion < 1 && state.returning && !state.changing && cut.index !== state.original) {
        cut.center.lerp(rest.center,1-motion);
        cut.rotation.slerp(rest.rotation,1-motion);
      }
    }
    separate(cuts,camera,state);
    if (!state.returning) state.present(cuts);
    for (const { group, cut, cast, kit, proof } of rack) {
      const full = !!prints.get(cut.index,"front");
      group.visible = (full || proof.ready()) && (state.edition !== "e" || cut.index === state.inRoom || !state.changing && opened > .21+.024*Math.abs(state.inRoom-cut.index));
      if (!group.visible) continue;
      group.position.copy(cut.center);
      group.quaternion.copy(cut.rotation);
      group.scale.setScalar(cut.scale);
      kit.pose(state,cut,dt,motion);
      kit.records(state,cut,dt,move,shot);
      placeSleeveShadow(cast, kit.card, cut.rotation.dot(camera.quaternion) ** 2 < .5);
      cast.visible = cut.shade > .03;
      cast.material.uniforms.strength.value = cut.shade;
    }
    if (!state.returning && !state.spreading && state.companion() < 0) {
      const { group, kit } = rack[selected];
      const last = (state.volume + kit.discs.length - 1) % kit.discs.length;
      state.controls.project(group, camera, state.center, state.inspecting, kit.discs[last]);
    }
    shade?.align(state.kinetic ? 1 : opened);
    controls.power.value = state.changing ? smoothstep(opened,.51,1) : smoothstep(opened,.26,1);
    controls.lift.value = zoom;
    controls.tint.value.lerp(rack[selected].hue,reduced ? 1 : 1 - Math.exp(-6.3*dt));
    const mark = cuts[selected].spine;
    controls.cubby.value.set(.5+.5*mark.x,.5+.5*mark.y);
    shift.copy(cuts[selected].center).project(camera);
    controls.shadeAt.value.lerp({x:.5+shift.x*.5,y:.47+shift.y*.5},reduced ? 1 : 1-Math.exp(-7*dt));
  }

  function draw(delta: number) {
    if (!valid || disposed) return;
    if (liveShelf) return shot.restore();
    const target = gl.getRenderTarget();
    const clearing = gl.autoClear;
    try {
      gl.autoClear = true;
      if (!fixed) finder.snap(camera);
      if (state.opened === 1 && !state.returning) {
        fixed = true;
        inFront.add(gl);
      }
      if (!captured || quiet < 1.25) {
        place(MathUtils.clamp(delta,.0001,.055));
        const field = shade && !state.changing && state.zoom > .04 && state.opened > .9;
        if (field) {
          finder.focusShelf(state.zoom);
          for (const { group, cut } of rack) if (cut.slide > .28) group.visible = false;
          gl.render(scene,camera);
          finder.backdrop.visible = shade.mesh.visible = shot.joinery.visible = false;
          finder.focus.visible = true;
          for (const { group, cut, proof } of rack) group.visible = cut.slide > .28 && (!!prints.get(cut.index,"front") || proof.ready());
        }
        gl.setRenderTarget(finder.image);
        gl.render(scene,camera);
        if (field) {
          finder.focus.visible = false;
          finder.backdrop.visible = shade.mesh.visible = shot.joinery.visible = true;
          for (const { group, cut, proof } of rack) group.visible = !!prints.get(cut.index,"front") || proof.ready();
        }
        captured = true;
      }
      gl.setRenderTarget(null);
      gl.render(finder.present,camera);
    } finally {
      shot.restore();
      gl.setRenderTarget(target);
      gl.autoClear = clearing;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    inFront.delete(gl);
    shot.dispose();
    state.assign();
    scene.clear();
    shade?.dispose();
    for (const item of rack) {
      item.kit.dispose();
      item.cast.material.dispose();
      item.proof.dispose();
    }
    for (const resource of [forms,platter,square,prints,finder]) resource.dispose();
  }

  return { warm, shoot, draw, hovered, dispose };
}
