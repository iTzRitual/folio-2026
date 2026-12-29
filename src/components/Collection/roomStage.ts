import {
  BoxGeometry, CircleGeometry, Color, Group, MathUtils, Mesh, PlaneGeometry, Raycaster, Scene, Vector2, Vector3,
  type Camera, type WebGLRenderer,
} from "three";
import { CONFIG } from "@/config/constants";
import { CabinetShot } from "./CabinetShot";
import { catalogue, geometry, inFront } from "./catalogue";
import { approachSlot, Cut, separate } from "./choreography";
import type { Journey } from "./journey";
import { shadow } from "./materials";
import { photo } from "./photo";
import { labelPrint, pressing, sleeveDepth, type PictureDisc } from "./pressing";
import { SetDown } from "./SetDown";
import { shelfProof } from "./physicalShelf";
import { shelfShadows } from "./shelfShadows";
import { viewfinder } from "./viewfinder";

const { damp, smoothstep } = MathUtils;

export function stage(gl: WebGLRenderer, state: Journey, print?: PictureDisc) {
  const shot = new CabinetShot(state);
  const { camera } = shot;
  const finder = viewfinder(gl, state);
  const scene = new Scene();
  const label = photo(CONFIG.workstation.VINYL.LABEL, catalogue[0].artist);
  const paper = new BoxGeometry(1,1,sleeveDepth);
  const platter = new CircleGeometry(.485,144);
  const square = new PlaneGeometry(1.47,1.47);
  const ray = new Raycaster();
  const shift = new Vector3();
  const cuts = catalogue.map((_,i) => new Cut(i,state.original));
  const move = new SetDown();
  const reflection = new Vector2();

  const rack = catalogue.map((album,i) => {
    const group = new Group();
    const rest = new Cut(i);
    rest.shelve(i-state.original);
    const art = photo(album.file,album.title,true);
    const proof = shelfProof(album,state.kinetic);
    const stock = pressing(i,art.texture,i ? art.texture : label.texture,reflection,print);
    const card = new Mesh(paper,stock.card);
    const disc = new Mesh(platter,stock.disc);
    const cast = new Mesh(square,shadow());
    const hue = new Color(album.color).convertLinearToSRGB();
    card.userData.album = disc.userData.album = i;
    cast.position.set(.03,-.061,-.036);
    group.add(cast,disc,card);
    scene.add(group);
    return { art, proof, group, rest, cut: cuts[i], card, disc, cast, stock, hue };
  });
  const shade = state.edition === "d" ? shelfShadows(cuts) : null;
  if (shade) scene.add(shade.mesh);
  const targets = rack.flatMap(r => [r.card,r.disc]);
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

  const staged = new Set<number>();
  const distance = (item: typeof rack[number]) => Math.abs(item.cut.index - state.original);
  const order = rack.slice().sort((a,b) => distance(a) - distance(b));
  const preview = order.slice(0, CONFIG.workstation.VINYL.TOUCH_PREVIEW_COUNT);
  let printed = 0;
  let compiled = false;
  let labelReady = false;

  function warm(room: Group) {
    if (disposed || staged.size === rack.length && labelReady) return;
    const batch = !elapsed && state.source.portrait ? preview : order;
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
    if (staged.size === batch.length && labelReady) return;
    for (const { art } of batch) art.load();
    batch.some(item => item.art.decode());
    if (!labelReady && label.ready()) {
      gl.initTexture(label.texture);
      labelReady = true;
    }
    if (printed < batch.length) {
      const { stock } = batch[printed++];
      gl.initTexture(stock.card.uniforms.plate.value);
      if (stock.motion) gl.initTexture(stock.motion.inkMap.value);
    }
    const next = batch.find(r => !staged.has(r.cut.index) && r.art.ready());
    if (!next) return;
    gl.initTexture(next.art.texture);
    staged.add(next.cut.index);
  }

  function hovered() {
    state.disc = -1;
    if (!captured || state.returning) return -2;
    if (state.browse && state.dragged) {
      if (state.reach >= .08) return state.sourceSlot;
      const nearest = approachSlot(cuts, state.cursor.x, state.cursor.y, camera.aspect);
      if (nearest >= 0) return nearest;
    }
    ray.setFromCamera(state.cursor,camera);
    const hits = ray.intersectObjects(targets,false);
    const hit = hits.find(h => h.object.visible && h.object.parent?.visible &&
      (!state.inspecting || h.object.userData.album === state.selected));
    if (hit) {
      const i = Number(hit.object.userData.album);
      if (hit.object === rack[i].disc) state.disc = i;
      return i;
    }
    return state.edition === "d" && !state.inspecting
      ? approachSlot(cuts, state.cursor.x, state.cursor.y, camera.aspect) : -1;
  }

  state.assign(() => {
    const { selected, deck } = state;
    const pressing = rack[selected];
    if (!deck || !staged.has(selected) || !captured) return;
    if (selected || pressing.stock.print) {
      const label = labelPrint(pressing.stock.disc.uniforms.plate.value);
      deck.replace({ index: selected, art: pressing.art.image(), label, print: pressing.stock.print });
    } else deck.replace(null);
    pressing.disc.material.transparent = true;
    move.take(pressing.disc,scene,state);
    state.swap();
  });

  function shoot(main: Camera, room: Group, delta: number) {
    if (disposed) return;
    elapsed += delta;
    warm(room);
    const available = staged.size === rack.length;
    state.prepared = available || staged.has(state.original) && (!state.reduced || elapsed > .52) || elapsed > 1.8;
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
      state.selected === onFilm && state.zoom === lastZoom && available &&
      Math.hypot(lastX-state.pointer.x,lastY-state.pointer.y) < .00018;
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
    for (const { group, cut, card, disc, cast, stock, art, proof } of rack) {
      const full = staged.has(cut.index);
      group.visible = (full || proof.ready()) && (state.edition !== "e" || cut.index === state.inRoom || !state.changing && opened > .21+.024*Math.abs(state.inRoom-cut.index));
      if (!group.visible) continue;
      group.position.copy(cut.center);
      group.quaternion.copy(cut.rotation);
      group.scale.setScalar(cut.scale);
      const uniforms = card.material.uniforms;
      uniforms.artwork.value = full ? art.texture : proof.texture;
      uniforms.focus.value = MathUtils.lerp(Number(cut.index === state.inRoom),Math.max(state.focus[cut.index],.75*cut.peek),motion);
      uniforms.light.value = Math.min(1,cut.light);
      uniforms.loaded.value = reduced || cut.index === state.original ? 1 : damp(uniforms.loaded.value,1,25,dt);
      const amount = cut.vinyl + cut.raised;
      uniforms.lift.value = Math.min(1,amount*2);
      disc.visible = amount > .003 && (cut.index > 0 || label.ready());
      disc.material.uniforms.light.value = uniforms.light.value;
      if (stock.motion) {
        const { motionInk, motionPhase } = stock.motion;
        if (state.changing && selected === cut.index) {
          motionInk.value = Math.min(motionInk.value, 1-.54*smoothstep(1-opened,.38,geometry.landing.contact));
          const angle = (state.deck?.rotation ?? 0) - motionPhase.value;
          motionPhase.value += Math.atan2(Math.sin(angle),Math.cos(angle)) * smoothstep(1-opened,.50,geometry.landing.contact);
        } else {
          const light = state.touching ? 1 : smoothstep(Math.abs(state.manual),.025,geometry.print.spin);
          const ink = geometry.print.exposure + (1-geometry.print.exposure)*light;
          motionInk.value = smoothstep(amount,.08,.72) * ink;
          motionPhase.value = (cut.spin - amount * .85 + state.twirl) * (state.turn < .5 ? 1 : -1);
        }
      }
      if (state.changing && selected === cut.index) {
        move.carry(disc,state,shot);
        const { contact, release } = geometry.landing;
        const exposure = smoothstep(1-opened,.425,contact);
        disc.material.uniforms.light.value = 1-.64*exposure;
        disc.material.uniforms.atDeck.value = exposure;
        disc.material.uniforms.inHand.value = 1-smoothstep(1-opened,contact,release);
      } else {
        disc.position.set(cut.vinyl,cut.raised,0);
        disc.rotation.z = cut.spin - amount * .85 + state.twirl;
        if (selected === cut.index && disc.visible) {
          shift.copy(disc.position).multiplyScalar(cut.scale).applyQuaternion(cut.rotation).add(cut.center).project(camera);
          state.placeSpindle(.5 + shift.x*.5,.5 - shift.y*.5);
        }
      }
      cast.position.z = cut.rotation.dot(camera.quaternion) ** 2 < .5 ? .036 : -.036;
      cast.visible = cut.shade > .03;
      cast.material.uniforms.strength.value = cut.shade;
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
          finder.backdrop.visible = shade.mesh.visible = false;
          finder.focus.visible = true;
          for (const { group, cut, proof } of rack) group.visible = cut.slide > .28 && (staged.has(cut.index) || proof.ready());
        }
        gl.setRenderTarget(finder.image);
        gl.render(scene,camera);
        if (field) {
          finder.focus.visible = false;
          finder.backdrop.visible = shade.mesh.visible = true;
          for (const { group, cut, proof } of rack) group.visible = staged.has(cut.index) || proof.ready();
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
      item.stock.dispose();
      item.cast.material.dispose();
      item.art.dispose();
      item.proof.dispose();
    }
    for (const resource of [paper,platter,square,label,finder]) resource.dispose();
  }

  return { warm, shoot, draw, hovered, dispose };
}
