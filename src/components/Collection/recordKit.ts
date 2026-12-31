import {
  Group, MathUtils, Mesh, Vector3, type Camera, type CircleGeometry,
  type ShaderMaterial, type Texture, type Vector2,
} from "three";
import { CONFIG } from "@/config/constants";
import type { Selection } from "@/lib/recordPlayer";
import { VinylFluid } from "@/lib/vinylFluid";
import { stockNumber } from "@/lib/vinylStock";
import { catalogue, geometry, leaves, printFile } from "./catalogue";
import type { CabinetShot } from "./CabinetShot";
import type { Cut } from "./choreography";
import type { jacketForms } from "./jacketGeometry";
import type { Journey } from "./journey";
import { poster } from "./poster";
import { jacket, wax } from "./pressing";
import type { PrintCache } from "./printCache";
import type { SetDown } from "./SetDown";

const { smoothstep, smootherstep, damp, lerp, clamp } = MathUtils;
const settings = CONFIG.workstation.VINYL.COLLECTION;
const point = new Vector3();

function mount(panel: ShaderMaterial, face: Texture | undefined, back: Texture | undefined, fallback: Texture) {
  const uniforms = panel.uniforms;
  uniforms.artwork.value = face ?? fallback;
  uniforms.reverseFace.value = back ?? fallback;
  uniforms.frontInk.value = Number(!!face);
  uniforms.rearInk.value = Number(!!back);
}

export function placeSleeveShadow(cast: Mesh, card: Mesh, reverse: boolean) {
  const turn = card.rotation.y;
  const sweep = Math.abs(Math.sin(turn));
  cast.position.z = (reverse ? 1 : -1) * (.036 + .5 * sweep);
  cast.scale.x = Math.abs(Math.cos(turn)) + card.scale.z * sweep;
}

export function turnDisc(disc: Mesh, radius: number, turn: number, camera: Camera) {
  disc.rotation.y = turn;
  disc.scale.setScalar(radius);
  if (turn <= 0 || turn >= Math.PI) return;
  const eye = disc.parent!.worldToLocal(camera.getWorldPosition(point));
  const reach = radius * Math.sin(turn);
  const distance = eye.z - disc.position.z;
  if (distance <= 0) return;
  const fraction = reach / (distance + reach);
  disc.position.lerp(eye, fraction);
  disc.scale.multiplyScalar(1 - fraction);
}

function spindle(disc: Mesh, state: Journey, camera: Camera) {
  disc.updateWorldMatrix(true,false);
  point.setFromMatrixPosition(disc.matrixWorld).project(camera);
  state.placeSpindle(.5 + point.x*.5,.5 - point.y*.5);
}

export function recordKit(index: number, forms: ReturnType<typeof jacketForms>, platter: CircleGeometry, pointer: Vector2,
  cache: PrintCache, proof: Texture) {
  const album = catalogue[index];
  const group = new Group();
  const cover = forms.get(album,"shelf");
  const card = new Mesh(cover, jacket(index,proof,pointer).card);
  const wing = new Mesh(cover, jacket(index,proof,pointer).card);
  const { media, depth } = album;
  const empty = album.prints.includes("frontEmpty");
  const twin = album.format === "twin";
  const windowSize = twin ? settings.TWIN_WINDOW : album.format === "window" ? settings.WINDOW : 0;
  const radius = CONFIG.workstation.VINYL.RADIUS/album.side;
  const discs = media.map((stock,number) => {
    const disc = new Mesh(platter,wax(index,proof,pointer));
    disc.name = album.title + " · " + (number + 1);
    disc.userData.volume = number;
    const uniforms = disc.material.uniforms;
    uniforms.stock.value = stockNumber(stock);
    uniforms.variance.value = .63*number + .33*index;
    disc.material.forceSinglePass = true;
    return disc;
  });
  const foldout = album.prints.some(key => key.startsWith("poster")) ? poster(proof) : null;
  const targets = [card,wing,...discs,...(foldout ? [foldout] : [])];
  for (const mesh of targets) mesh.userData.album = index;
  group.add(...targets);
  const face = (key: string) => cache.get(index,key)?.texture;
  let playingBack = false;
  const fluids: VinylFluid[] = [];
  let outgoing: VinylFluid | undefined;

  function liquid(volume: number) {
    return fluids[volume] ??= new VinylFluid(media[volume] === "smoke-fluid");
  }

  function flowing() {
    return fluids.some((fluid,n) => discs[n].visible && fluid.moving);
  }

  function take(state: Journey): Selection | undefined {
    const { volume, reversed } = state;
    const stock = media[volume];
    const side = "label" + (volume+1) + (reversed ? "b" : "a");
    const art = cache.get(index,empty ? "frontEmpty" : "front");
    const print = cache.get(index,side);
    const marble = stock === "marble";
    const surface = marble ? cache.get(index,"disc" + (volume+1) + "a") : stock === "picture" ? print : undefined;
    if (!art || !print && printFile(index,side) || marble && !surface) return;
    let label = print?.image();
    if (!label) {
      const blank = document.createElement("canvas");
      blank.width = blank.height = 8;
      const paint = blank.getContext("2d")!;
      paint.fillStyle = "#1e1e21";
      paint.fillRect(0,0,8,8);
      label = blank;
    }
    playingBack = reversed;
    if (stock.endsWith("-fluid")) {
      outgoing = liquid(volume);
      outgoing.carried = !state.reduced;
    }
    return {
      index, art: art.image(), label,
      print: { stock, number: volume, reverse: reversed, rpm: album.rpm, surface: surface?.image(), fluid: outgoing },
    };
  }

  function pose(state: Journey, cut: Cut, dt: number, motion: number) {
    const selected = index === state.selected;
    const progress = selected ? state.openAmount : 0;
    const page = progress ? leaves(album,state.volume)[state.page] : undefined;
    const opening = page ? smootherstep(progress,.26,1) * smootherstep(state.sheetAmount,0,1) : 0;
    const sheet = opening * (1-smootherstep(state.sheetAmount,0,1));
    const filed = state.opened < 1 && state.inRoom === index && state.deck?.current()?.index === index;
    const lining = empty && selected && (state.zoom > .004 || state.changing || filed) ? face("frontEmpty") : undefined;
    const art = lining ?? face("front");
    const useSheet = !art && cache.sheet.ready();
    const front = art ?? (useSheet ? cache.sheet.texture : proof);
    const back = face("back");
    const full = card.material.uniforms;
    const lap = wing.material.uniforms;
    full.focus.value = lerp(Number(index === state.inRoom),Math.max(state.focus[index],.75*cut.peek),motion);
    full.light.value = Math.min(1,cut.light);
    full.loaded.value = state.reduced || index === state.original ? 1 : damp(full.loaded.value,1,25,dt);
    full.lift.value = Math.min(1,(cut.vinyl + cut.raised)*2);
    full.hasSpines.value = Number(cache.spines.ready());
    full.spines.value = full.hasSpines.value ? cache.spines.texture : proof;
    full.lap.value = 0;
    full.useSheet.value = useSheet && !page;
    const aperture = selected && !state.changing && cut.slide > .7 && (twin || lining) && progress < .24 ? windowSize : 0;
    full.aperture.value[0] = aperture;
    full.aperture.value[1] = twin ? aperture : 0;
    if (foldout) foldout.visible = false;
    card.geometry = cut.slide > .04 || cut.peek > .1 ? forms.get(album,"cover") : cover;
    card.visible = true;
    card.scale.set(1,1,depth);
    card.position.z = 0;
    card.rotation.y = selected && state.kinetic ? smootherstep(state.sleeveTurn,0,1) * Math.PI : 0;
    wing.visible = !!page && opening > 0;
    if (!page || !wing.visible) {
      mount(card.material,front,back,proof);
      return;
    }
    const spread = !!page.right;
    const left = face(page.left);
    if (foldout && page.poster) {
      wing.visible = false;
      mount(card.material,front,back,proof);
      if (!left) return;
      const isPortrait = page.poster === "portrait";
      const withdraw = smootherstep(opening,.02,.72);
      const size = isPortrait ? 2/3 : 1;
      const ink = foldout.material.uniforms;
      ink.face.value = left;
      ink.reverseFace.value = page.reverse ? face(page.reverse) ?? left : left;
      ink.portrait.value = Number(isPortrait);
      ink.amount.value = smoothstep(opening,.12,1);
      foldout.visible = true;
      foldout.rotation.z = isPortrait ? Math.PI/2 : 0;
      foldout.scale.setScalar(size * smootherstep(opening,0,.38));
      foldout.position.set(0,0,.04*(1-withdraw) + .13*Math.sin(opening*Math.PI));
      card.scale.set(1-.7*withdraw,1-.7*withdraw,depth);
      card.position.z = -.59*withdraw;
      card.visible = withdraw < 1;
      return;
    }
    if (empty && page.left === "credits" && left?.image) card.scale.y = left.image.height / left.image.width;
    const right = page.right ? face(page.right) : left;
    wing.geometry = card.geometry = forms.get(album,page.hinged ? "leaf" : "insert");
    lap.focus.value = full.focus.value;
    lap.light.value = full.light.value;
    lap.lift.value = 1;
    lap.lap.value = full.lap.value = page.hinged ? opening : 0;
    full.hasSpines.value = 0;
    const thickness = page.hinged ? depth*.49 : settings.LEAF_DEPTH;
    wing.scale.z = thickness;
    card.scale.z = page.hinged ? thickness : depth;
    card.position.z = -.5*thickness;
    mount(card.material,right,back,proof);
    if (page.hinged) {
      const theta = settings.HINGE*opening - sheet*.44;
      mount(wing.material,front,left,proof);
      wing.rotation.y = -theta;
      wing.position.set(.5*(Math.cos(theta)-1),0,.5*(thickness + Math.sin(theta)));
    } else {
      mount(wing.material,opening < .5 || !spread ? front : left,back,proof);
      wing.rotation.y = -Math.sin(opening*Math.PI) * .32 - sheet*.19;
      wing.position.set(-opening*(spread ? 1.035 : 1.12),0,
        .5*(depth + thickness) + Math.sin(opening*Math.PI)*.34 + sheet*.2);
      if (!spread) wing.visible = opening < .97;
    }
  }

  function records(state: Journey, cut: Cut, dt: number, move: SetDown, shot: CabinetShot) {
    const selected = index === state.selected;
    const volume = selected ? state.volume : 0;
    const count = discs.length;
    const amount = cut.vinyl + cut.raised;
    const exposure = smoothstep(amount,.26,.94);
    const rear = selected && state.turn > .5;
    for (let n=0; n<count; n++) {
      const disc = discs[n];
      const active = volume === n;
      const flying = active && selected && state.changing;
      const rank = (n-volume+count)%count;
      const uniforms = disc.material.uniforms;
      const stock = media[n];
      const dieCut = card.material.uniforms.aperture.value[0] > 0;
      const wasVisible = disc.visible;
      const previousAngle = disc.rotation.z;
      disc.visible = flying || !state.changing && (active && amount > .003 || dieCut || exposure > 0);
      if (!disc.visible) continue;
      const a = face("label" + (n+1) + "a");
      const b = face("label" + (n+1) + "b");
      const flip = flying && playingBack;
      const label = flip ? b : a;
      uniforms.hasLabel.value[0] = Number(!!label);
      uniforms.hasLabel.value[1] = Number(!!b);
      uniforms.labelMap.value = label ?? proof;
      uniforms.opposite.value = b ?? proof;
      uniforms.light.value = card.material.uniforms.light.value;
      if (stock === "marble") uniforms.swirlMap.value = face("disc"+(n+1)+"a") ?? proof;
      if (stock === "picture") uniforms.swirlMap.value = (flying ? label : rear ? b : a) ?? proof;
      if (flying) {
        move.carry(disc,state,shot);
        const { contact, release } = geometry.landing;
        const descend = smoothstep(1-state.opened,.425,contact);
        uniforms.light.value = 1-.64*descend;
        uniforms.atDeck.value = descend;
        uniforms.inHand.value = 1-smoothstep(1-state.opened,contact,release);
      } else {
        const extent = 1 + rank * settings.STAGGER * exposure / Math.max(amount,.001);
        const z = (count-1)*.5-rank;
        const layer = twin && !exposure ? .5-n : (rear && !state.kinetic ? -z : z);
        disc.position.set(cut.vinyl*extent,cut.raised*extent,settings.LEAF_DEPTH*layer);
        const angle = state.kinetic
          ? state.reduced ? 0 : settings.REVEAL_ANGLE * (1 - state.zoom**2 * smoothstep(state.exchange,0,1))
          : cut.spin - amount * .85;
        const turn = selected && active && state.kinetic ? smootherstep(state.turn,0,1) * Math.PI : 0;
        turnDisc(disc,radius,turn,shot.camera);
        disc.rotation.z = active && selected ? (twin ? angle * exposure : angle) + state.twirl : 0;
        disc.renderOrder = count-rank;
        if (selected && active) spindle(disc,state,shot.camera);
      }
      if (stock.endsWith("-fluid")) {
        const fluid = liquid(n);
        const sign = flip ? -1 : 1;
        if (flying && 1-state.opened >= geometry.landing.contact) {
          fluid.carried = false;
        } else if (!state.reduced) {
          disc.updateWorldMatrix(true,false);
          const m = disc.matrixWorld.elements;
          const size = Math.hypot(m[0],m[1],m[2]);
          const angle = disc.rotation.z - previousAngle;
          const speed = flying ? state.deck?.angularVelocity ?? 0 :
            wasVisible ? Math.atan2(Math.sin(angle),Math.cos(angle)) / dt : 0;
          fluid.advance(dt, -sign*m[1]/size, -m[5]/size, sign*clamp(speed,-18,18));
        }
        uniforms.swirlMap.value = fluid.texture;
        uniforms.liquidPose.value.set(sign,fluid.lag);
      }
    }
  }

  function dispose() {
    if (outgoing) outgoing.carried = false;
    for (const fluid of fluids) if (fluid && fluid !== outgoing) fluid.texture.dispose();
    foldout?.geometry.dispose();
    for (const mesh of targets) mesh.material.dispose();
  }

  return { group, card, targets, discs, pose, records, take, flowing, dispose };
}
