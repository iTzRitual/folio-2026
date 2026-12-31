import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { Box3, Group, Matrix4, Mesh, PerspectiveCamera, Raycaster, Vector2, Vector3 } from "three";
import { OBB } from "three/examples/jsm/math/OBB.js";
import { CabinetShot } from "@/components/Collection/CabinetShot";
import { catalogue, geometry, leaves, printFile, shelfLayout } from "@/components/Collection/catalogue";
import { Cut, separate } from "@/components/Collection/choreography";
import { nearDiscRim, ShelfPicking } from "@/components/Collection/shelfPicking";
import { jacketForms } from "@/components/Collection/jacketGeometry";
import { jacketStock } from "@/components/Collection/jacketStock";
import { Journey } from "@/components/Collection/journey";
import { collectionTarget } from "@/components/Collection/materials";
import { placeSleeveShadow, turnDisc } from "@/components/Collection/recordKit";
import { photo } from "@/components/Collection/photo";
import sharp from "sharp";
import sleevePreviews from "@/components/Collection/sleevePreviews.json";
import { CONFIG } from "@/config/constants";
import { RecordPlayer } from "@/lib/recordPlayer";
import { stockNumber } from "@/lib/vinylStock";
import { VinylFluid } from "@/lib/vinylFluid";

for (const yaw of [-.24,Math.PI+.24]) {
  const view = new PerspectiveCamera(35,1.6);
  const cast = new Raycaster();
  const pose = new Matrix4().makeRotationY(yaw).setPosition(-.82,.22,-3);
  for (const [radius,expected] of [[.7,false],[1.045,true],[1.14,false]] as const) {
    for (const angle of [0,Math.PI/2,Math.PI]) {
      const tip = new Vector3(Math.cos(angle)*radius,Math.sin(angle)*radius,0).applyMatrix4(pose).project(view);
      cast.setFromCamera(new Vector2(tip.x,tip.y),view);
      assert.equal(nearDiscRim(cast.ray,pose),expected);
    }
  }
}

const target = collectionTarget();
assert.equal(target.depthBuffer, true);
assert.equal(target.samples, CONFIG.antialiasing.WORKSTATION_MSAA_SAMPLES);
assert.equal(target.resolveDepthBuffer, false);
target.dispose();

assert.deepEqual(Object.keys(sleevePreviews), catalogue.map(album => album.id));
for (const payload of Object.values(sleevePreviews)) {
  assert.ok(payload.startsWith("data:image/webp;base64,"));
  const bytes = Buffer.from(payload.split(",")[1], "base64");
  assert.equal(bytes.toString("ascii",8,12), "WEBP");
  assert.ok(bytes.length > 50 && bytes.length < 4096);
}

assert.equal(new Set(catalogue.map(a => a.id)).size,catalogue.length);
for (const [i,record] of catalogue.entries()) {
  assert.ok(record.depth > 0 && record.depth < .1);
  assert.equal(record.sides.length,2*record.media.length);
  assert.ok(record.sides.every(Boolean));
  assert.ok(record.rpm === CONFIG.workstation.VINYL.RPM || record.rpm === 45);
  assert.ok(existsSync("public" + record.file));
  assert.ok(printFile(i,"back"));
  for (const print of record.prints) assert.ok(existsSync("public" + printFile(i,print)),record.id + " " + print);
  for (const [n,stock] of record.media.entries()) {
    assert.ok(stockNumber(stock) >= 0);
    for (const spread of leaves(record,n)) {
      assert.ok(printFile(i,spread.left));
      if (spread.right) assert.ok(printFile(i,spread.right));
      if (spread.reverse) assert.ok(printFile(i,spread.reverse));
    }
  }
}

assert.deepEqual(Object.keys(jacketStock).sort(),catalogue.map(album => album.id).sort());
{
  const camera = new PerspectiveCamera(35,1.6,.001,50);
  camera.position.set(.13,-.04,.92);
  camera.updateMatrixWorld();
  const rack = new Group();
  rack.scale.setScalar(.32);
  rack.rotation.set(-.05,.14,-.04);
  const disc = new Mesh();
  const card = new Mesh();
  const cast = new Mesh();
  rack.add(disc,card,cast);
  const projected = new Vector3();
  const { LEAF_DEPTH } = CONFIG.workstation.VINYL.COLLECTION;
  for (const album of catalogue) {
    const radius = CONFIG.workstation.VINYL.RADIUS / album.side;
    card.scale.z = album.depth;
    for (let frame=0; frame<=120; frame++) {
      const turn = Math.PI * (1 - Math.abs(1-frame/60));
      card.rotation.y = turn;
      placeSleeveShadow(cast,card,false);
      const depth = .5 * (Math.sin(turn) + Math.abs(Math.cos(turn)) * album.depth);
      assert.ok(cast.position.z < -depth, album.title + " · sleeve shadow");
      disc.position.set(.98, .04, (album.media.length-1)*LEAF_DEPTH*.5);
      const front = disc.position.z;
      const center = disc.getWorldPosition(new Vector3()).project(camera);
      turnDisc(disc,radius,turn,camera);
      const back = disc.position.z - Math.abs(Math.sin(disc.rotation.y))*disc.scale.x;
      assert.ok(back >= front - 1e-8, album.title + " · disc clearance");
      disc.getWorldPosition(projected).project(camera);
      assert.ok(Math.hypot(projected.x-center.x,projected.y-center.y)<1e-8);
      if (frame % 60 === 0) assert.equal(disc.scale.x,radius);
    }
  }
}

const forms = jacketForms();
for (const album of catalogue) {
  const shape = forms.get(album,"cover");
  assert.equal(shape,forms.get(album,"cover"));
  const position = shape.getAttribute("position");
  const fold = shape.getAttribute("foldData");
  const uv = shape.getAttribute("uv");
  const normal = shape.getAttribute("normal");
  const spine = new Set<number>();
  let lining = 0;
  const slots = new Set<number>();
  const stock = jacketStock[album.id];
  const paperSize = stock.size;
  assert.ok(Math.abs(album.side*album.depth*1000-album.mm)<1e-6);
  let thinnest = 1;
  let previousZ = 0;
  let rowStart = 0;
  for (let i=0;i<position.count;i++) {
    const panel = fold.getX(i);
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    assert.ok(Math.abs(x)<.51 && Math.abs(y)<.51 && Math.abs(z)<.79);
    if (panel === 0) {
      assert.ok(z < 0 && normal.getZ(i) > .99);
      assert.ok(Math.abs(uv.getX(i)-x-.5)<1e-6 && Math.abs(uv.getY(i)-y-.5)<1e-6);
      lining++;
    }
    if (Math.abs(panel) === 1) {
      assert.ok(panel*normal.getZ(i)>0);
      assert.ok(Math.abs((uv.getX(i)-.5)*panel-x)<.014);
      assert.ok(Math.abs(uv.getY(i)-.5-y)<.006);
    }
    if (panel === 2) {
      assert.ok(normal.getX(i)<0);
      assert.ok(Math.abs(y+.5-uv.getY(i))<.002);
      const start = uv.getX(i) === 0;
      if (start) rowStart = z;
      else assert.ok(z > previousZ,album.id);
      if (uv.getX(i) === 1) thinnest = Math.min(thinnest,z-rowStart);
      previousZ = z;
      const at = (1-uv.getY(i))*paperSize;
      const creased = stock.dents.some(dent => Math.abs(at-(dent.fromTop<0?paperSize:0)-dent.fromTop) < dent.span);
      if (!creased) assert.ok(Math.abs(z-fold.getW(i)+.5)<.2,album.id);
      spine.add(fold.getW(i));
    }
    if (panel === 4 && fold.getZ(i)>2) slots.add(uv.getX(i));
  }
  assert.equal(lining,album.format === "window" ? 4 : 0);
  assert.ok(spine.size>3);
  assert.ok(thinnest*album.mm > .51,album.id);
  if (album.id === "fire-jericho") assert.ok(thinnest < .5);
  if (album.id === "enemy") assert.ok(thinnest > .64);
  const double = album.format === "twin" || album.format === "gatefold" && album.media.length > 1;
  assert.equal(slots.size/2,album.format === "box" ? 0 : double ? 2 : 1,album.id);
}
forms.dispose();

const end = catalogue.length - 1;
const source = { x: .25, y: .5, width: .25, height: .33, portrait: false };

for (const edition of ["d","e"] as const) {
  const room = new Group();
  const cabinet = new Group();
  const shelf = new Group();
  const featured = new Group();
  const print = new Group();
  const open = new Group();
  const hidden = new Group();
  cabinet.name = "MusicCabinet";
  featured.name = "FeaturedRecord";
  print.name = "RecordSleeve";
  print.position.set(-.238,.182,.146);
  print.rotation.set(-.1,.23,.015);
  open.name = "Sleeve.folded";
  hidden.name = "Pressed.twelve";
  hidden.visible = false;
  room.add(cabinet);
  cabinet.add(shelf,featured);
  shelf.add(open,hidden);
  featured.add(print);
  const journey = new Journey(edition,source,false,false,undefined,edition === "d");
  const shot = new CabinetShot(journey);
  const main = new PerspectiveCamera(37,1.6,.01,100);
  main.position.set(.84,.24,1.32);
  main.updateMatrixWorld(true);
  const first = main.matrixWorld.clone();
  const move = { frame() { assert.fail("unexpected turntable cue"); } };
  const sleeve = new Cut(0);
  journey.opened = CONFIG.workstation.VINYL.SHELF_HANDOFF;
  assert.ok(shot.update(main,room,move,true));
  assert.ok(featured.visible && open.visible && !hidden.visible);
  const atSwitch = main.matrixWorld.clone();
  assert.ok(!first.equals(atSwitch));
  shot.restore();
  assert.ok(first.equals(main.matrixWorld));
  assert.ok(shot.update(main,room,move,false));
  assert.ok(!featured.visible && !hidden.visible);
  assert.equal(open.visible,edition === "e");
  assert.ok(main.matrixWorld.equals(atSwitch));
  sleeve.update(1/60,journey,shot,false);
  assert.ok(sleeve.center.distanceTo(shot.sleeve)<.00001);
  assert.ok(sleeve.rotation.angleTo(shot.orientation)<.00001);
  assert.ok(Math.abs(sleeve.scale-catalogue[sleeve.index].side)<.00001);
  shot.dispose();
  assert.ok(featured.visible && open.visible && !hidden.visible);
  assert.ok(first.equals(main.matrixWorld));
}


function progress(state: Journey, frames = 100, seconds = 1/60) {
  for (let i=0; i<frames; i++) state.update(seconds);
}

function launch(edition: "d" | "e", reduce = false, deck?: RecordPlayer) {
  const view = new Journey(edition, source, reduce, true, deck);
  progress(view, 8);
  assert.equal(view.opened, 0);
  view.prepared = true;
  progress(view);
  assert.equal(view.opened, 1);
  return view;
}

const album = launch("d");
const credit = launch("d");
const covers = catalogue.map((_, i) => ({ slide: Number(i === 0) }));
credit.present(covers);
credit.inspect();
progress(credit);
let placed = 0;
credit.assign(() => { placed++; });
credit.go(3);
credit.present(covers);
assert.equal(credit.snapshot(), 0);
assert.equal(credit.destination(), 3);
covers[0].slide = .52;
credit.present(covers);
assert.equal(credit.captionOpacity, 0);
credit.put();
credit.go(0);
covers[0].slide = 1;
credit.present(covers);
progress(credit);
assert.equal(credit.snapshot(), 0);
assert.equal(credit.captionOpacity, 1);
assert.equal(placed, 0);
credit.go(4);
credit.put();
covers[0].slide = 0;
covers[4].slide = .86;
credit.present(covers);
progress(credit);
assert.equal(credit.snapshot(), 4);
assert.ok(credit.captionOpacity > 0 && credit.captionOpacity < 1);
assert.equal(placed, 0);
covers[4].slide = 1;
credit.present(covers);
progress(credit);
assert.equal(placed, 1);
const fan = launch("e");
fan.present(covers);
fan.go(6);
fan.position = 2.8;
fan.present(covers);
assert.equal(fan.captionOpacity, 0);
progress(fan);
fan.present(covers);
assert.equal(fan.captionOpacity, 1);
assert.equal(fan.snapshot(), 6);
const directed = launch("d");
directed.startAt(catalogue[3].id);
progress(directed, 4);
assert.equal(directed.selected, 0);
progress(directed);
assert.equal(directed.selected, 3);
directed.startAt("outside-the-catalogue");
progress(directed);
assert.equal(directed.selected, 3);
const interrupted = launch("e");
interrupted.startAt(catalogue[6].id);
interrupted.scroll(0, 115, 0, 0);
progress(interrupted);
assert.equal(interrupted.selected, 1);
let updates = 0;
const detach = album.subscribe(() => updates++);
album.press(2, 600, 440, 0, 0);
album.move(3, 380, 440, 60, 1440, 900);
assert.equal(album.target, 0);
album.move(2, 380, 440, 70, 1440, 900);
progress(album, 15);
assert.equal(album.comparison(), 0);
assert.equal(album.snapshot(), 0);
assert.equal(album.selected, 1);
assert.ok(Math.abs(album.position - .51) < .02);
album.move(2, 595, 440, 170, 1440, 900);
album.release(2, 310, 0);
progress(album);
assert.equal(album.comparison(), -1);
assert.equal(album.position, 0);

album.press(3, 1070, 440, 350, 0);
album.move(3, 5, 455, 446, 1440, 900);
album.release(3, 448, 1);
progress(album);
assert.equal(album.position, 1);
assert.equal(album.selected, 1);
assert.equal(album.relay, false);
album.press(4, 800, 370, 550, 2);
album.move(4, 770, 570, 700, 1440, 900);
assert.ok(album.reach > .8);
assert.equal(album.snapshot(), 2);
assert.equal(album.selected, 1);
album.release(4, 710, 2);
assert.equal(album.relay, false);
progress(album);
assert.equal(album.selected, 2);
assert.equal(album.sourceSlot, -1);

album.press(6, 885, 370, 760, 3);
album.move(6, 730, 570, 830, 1440, 900);
assert.equal(album.snapshot(), 3);
album.cancel();
assert.equal(album.snapshot(), 2);

album.press(5, 610, 540, 920, 2);
album.move(5, 398, 540, 990, 1440, 900);
assert.equal(album.comparison(), 2);
album.cancel();
progress(album);
assert.equal(album.comparison(), -1);
assert.equal(album.dragging, false);
assert.equal(album.target, album.position);
assert.ok(Number.isInteger(album.position));
assert.ok(updates > 0);
detach();

for (const [width, height, fps] of [[1440,810,30], [1242,1000,60], [1080,960,120], [820,1180,60], [390,844,30], [360,854,60]]) {
  const room = new Group();
  const cabinet = new Group();
  cabinet.name = "MusicCabinet";
  room.add(cabinet);
  const state = new Journey("d",source,false,false,undefined,true);
  state.prepared = true;
  state.opened = 1;
  const shot = new CabinetShot(state);
  const camera = new PerspectiveCamera(35,width/height);
  assert.ok(shot.update(camera,room,{ frame() { assert.fail("unexpected turntable cue"); } }));
  const rack = catalogue.map((_,i) => new Cut(i));
  const shelf = new ShelfPicking();
  const ray = new Raycaster();
  const pointer = new Vector2();
  const original = new Vector3();
  for (const featured of [0,Math.floor(end/2),end]) {
    const slots = rack.filter(item => item.index !== featured);
    for (const direction of [slots,slots.slice().reverse()]) {
      for (const cut of direction) {
        cut.shelve(cut.index-featured);
        for (const height of [-.42,0,.42]) {
          original.set(-.5,height,0).multiplyScalar(cut.scale).applyQuaternion(cut.rotation).add(cut.center).project(shot.camera);
          pointer.set(original.x,original.y);
          ray.setFromCamera(pointer,shot.camera);
          assert.equal(shelf.hit(ray.ray,pointer,shot.camera,featured),cut.index);
        }
      }
    }
  }
  const bounds = rack.map(() => new OBB());
  const screen = rack.map(() => new Box3());
  const paper = new Box3();
  const pose = new Matrix4();
  const scale = new Vector3();
  const advance = (frames: number) => {
    for (let frame=0; frame<frames; frame++) {
      state.update(1/fps);
      const blocked = rack.some(c => c.index !== state.selected && c.slide > .63);
      for (const cut of rack) cut.update(1/fps,state,shot,blocked);
      separate(rack,shot.camera,state);
      for (const cut of rack) {
        const i = cut.index;
        pose.compose(cut.center,cut.rotation,scale.setScalar(cut.scale));
        const sleeveDepth = catalogue[i].depth;
        paper.min.set(-.5,-.5,-sleeveDepth/2);
        paper.max.set(.5 + cut.vinyl,.5 + cut.raised,sleeveDepth/2);
        bounds[i].fromBox3(paper).applyMatrix4(pose);
        for (let j=0; j<i; j++) {
          assert.ok(!bounds[i].intersectsOBB(bounds[j]), `sleeves ${j}/${i} intersect at ${width}×${height}`);
        }
        screen[i].copy(paper).applyMatrix4(pose.premultiply(shot.camera.matrixWorldInverse).premultiply(shot.camera.projectionMatrix));
      }
    }
  };
  advance(fps*1.5);
  for (const next of [1,0,end,6]) {
    const current = state.selected;
    state.aim(.55,.34,1,1);
    state.hover(next);
    advance(fps * .6);
    if (width > height && next <= 1) {
      assert.ok(screen[current].max.x < screen[next].min.x, `no gap before sleeve ${next} at ${width}×${height}`);
    }
    state.press(1,550,340,0,next);
    for (let n=1; n<=12; n++) {
      state.move(1,550,340+20*n,20*n,1000,1000);
      advance(Math.ceil(.02*fps));
    }
    advance(fps*.25);
    assert.equal(state.companion(),next);
    assert.ok(screen[current].min.x > -1 && screen[next].max.x < 1, `sleeves outside ${width}×${height}`);
    state.release(1,540,next);
    advance(fps*.7);
    assert.equal(state.selected,next);
  }
  for (const next of [5,end,3,1,0,end,-1]) {
    state.hover(next);
    advance(2);
  }
  shot.dispose();
}

for (const fps of [30, 60, 120]) {
  const firstLook = new Journey("d",source,false,false,undefined,true);
  firstLook.prepared = true;
  firstLook.opened = 1;
  const shot = new CabinetShot(firstLook);
  const spine = new Cut(1);
  const edge = new Vector3();
  let overhang = 0;
  for (let frame=0; frame<fps*2; frame++) {
    firstLook.update(1/fps);
    spine.update(1/fps, firstLook, shot, false);
    for (let j=-32; j<=32; j++) {
      edge.set(spine.scale*j/64,-spine.scale/2,0).applyQuaternion(spine.rotation).add(spine.center);
      if (edge.z <= geometry.shelf.depth) assert.ok(edge.y >= geometry.shelf.surface);
      else overhang = Math.max(overhang,geometry.shelf.surface-edge.y);
    }
  }
  shot.dispose();
  assert.ok(overhang > .01);
  const repeat = new Journey("d",source,false,false,undefined,true);
  repeat.skipHint();
  repeat.prepared = true;
  repeat.opened = 1;
  progress(repeat,Math.round(fps * geometry.browse.lift),1/fps);
  assert.equal(repeat.pullHint,0);
  assert.equal(repeat.hint,0);
  const rack = new Journey("d",source,false,false,undefined,true);
  const wait = (time = .65) => progress(rack,Math.ceil(fps * time),1/fps);
  rack.prepared = true;
  wait(geometry.approach + geometry.browse.lift);
  assert.ok(rack.pullHint > .95);
  assert.equal(rack.comparison(),-1);
  assert.equal(rack.position,0);
  wait();
  assert.equal(rack.pullHint,0);
  assert.equal(rack.hint,geometry.browse.rest);
  wait(2);
  assert.equal(rack.pullHint,0);
  assert.equal(rack.selected,0);
  rack.press(1,780,317,100,1);
  rack.move(1,1140,320,160,1440,900);
  rack.skim(end);
  wait();
  assert.equal(rack.sourceSlot,end);
  assert.equal(rack.reach,0);
  assert.equal(rack.hint,0);
  assert.equal(rack.pullHint,0);
  rack.move(1,1120,565,220,1440,900);
  rack.skim(2);
  wait();
  assert.equal(rack.comparison(),0);
  assert.equal(rack.companion(),end);
  assert.equal(rack.selected,0);
  rack.move(1,1120,317,440,1440,900);
  wait();
  assert.equal(rack.companion(),-1);
  rack.release(1,455,end);
  wait();
  assert.equal(rack.selected,0);
  assert.equal(rack.browse,undefined);
  rack.press(2,197,245,600,4);
  rack.move(2,135,498,700,390,844);
  wait();
  rack.release(2,730,4);
  wait();
  assert.equal(rack.selected,4);
  assert.equal(rack.companion(),-1);
  assert.equal(rack.browse,undefined);
  rack.press(3,104,245,910,0);
  rack.move(3,128,524,1050,390,844);
  wait();
  assert.equal(rack.comparison(),4);
  assert.equal(rack.companion(),0);
  rack.cancel();
  wait();
  assert.equal(rack.selected,4);
  assert.equal(rack.comparison(),-1);
  assert.equal(rack.companion(),-1);
}

for (const edition of ["d","e"] as const) {
  for (const reduce of [false,true]) {
    const gallery = launch(edition, reduce);
    gallery.scroll(0, 116, 0, 800);
    progress(gallery);
    assert.equal(gallery.position, 1);
    gallery.scroll(107, 30, 0, 1100);
    progress(gallery);
    assert.equal(gallery.position, 2);
    gallery.scroll(0, 5400, 0, 1600);
    progress(gallery);
    assert.equal(gallery.position, end);
    gallery.scroll(0, -8200, 0, 1800);
    progress(gallery);
    assert.equal(gallery.position, 0);
    gallery.inspect(3);
    progress(gallery);
    assert.equal(gallery.zoom, 1);
    gallery.flip();
    progress(gallery);
    assert.equal(gallery.turn, 1);
    gallery.go(4);
    assert.equal(gallery.reversed, false);
    assert.equal(gallery.turn, 0);
    gallery.back();
    progress(gallery);
    assert.equal(gallery.zoom, 0);
    assert.equal(gallery.opened, 1);
    gallery.back();
    gallery.go(0);
    progress(gallery);
    assert.equal(gallery.closing, true);
    assert.equal(gallery.selected, 4);
  }
}

function openPrint(reduced = false) {
  const sleeve = new Journey("d", source, reduced, true, undefined, true);
  sleeve.prepared = true;
  progress(sleeve);
  sleeve.inspect();
  progress(sleeve, 275);
  assert.equal(sleeve.zoom, 1);
  assert.equal(sleeve.manual, 0);
  assert.equal(sleeve.twirl, 0);
  return sleeve;
}

for (const fps of [30, 60, 120]) {
  const picture = openPrint();
  const from = picture.twirl;
  picture.spin();
  progress(picture, fps, 1 / fps);
  assert.ok(picture.twirl - from < -1.84 && picture.twirl - from > -1.90);
  picture.flip();
  progress(picture, fps, 1 / fps);
  picture.spin();
  assert.ok(picture.manual > 0);
  picture.motionPreference(true);
  assert.equal(picture.manual, 0);
  picture.go(4);
  assert.equal(picture.twirl, 0);
  picture.go(3);
  picture.spin();
  const stopped = picture.twirl;
  progress(picture);
  assert.equal(picture.twirl, stopped);
}

for (const reduced of [true,false]) {
  const box = catalogue.findIndex(item => item.id === "enemy");
  const collection = new Journey("d",source,reduced,false,new RecordPlayer(true),true);
  assert.equal(catalogue[collection.original].id, "fire-jericho");
  assert.equal(catalogue[collection.selected].file, CONFIG.workstation.RECORD_COVER_URL);
  assert.equal(printFile(collection.selected,"label1a"), CONFIG.workstation.VINYL.LABEL);
  assert.equal(collection.deck?.hasAlbum, false);
  collection.prepared = true;
  collection.startAt("enemy",true);
  progress(collection,230);
  assert.equal(collection.selected,box);
  assert.ok(collection.inspecting);
  assert.deepEqual(catalogue[box].media,["red","yellow","black"]);
  collection.choose(-1);
  collection.choose(3);
  assert.equal(collection.wanted,0);
  collection.spin();
  collection.choose(2);
  if (!reduced) {
    progress(collection,6);
    assert.ok(collection.exchange < 1);
    assert.equal(collection.volume,0);
  }
  progress(collection);
  assert.equal(collection.volume,2);
  assert.equal(collection.twirl,0);
  assert.equal(collection.manual,0);
  assert.equal(collection.exchange,1);
  collection.disc = box;
  collection.hitVolume = 1;
  collection.press(12,104,116,720,box);
  collection.release(12,755,box);
  progress(collection);
  assert.equal(collection.volume,1);
  collection.flip();
  progress(collection);
  assert.equal(collection.turn,1);
  assert.equal(collection.sleeveTurn, 0);
  collection.flipSleeve();
  progress(collection);
  assert.equal(collection.turn, 1);
  assert.equal(collection.sleeveTurn, 1);
  collection.contents(0);
  progress(collection);
  assert.equal(collection.openAmount,1);
  assert.equal(collection.sleeveTurn,0);
  assert.equal(collection.turn,1);
  collection.contents(1);
  progress(collection);
  assert.equal(collection.page,1);
  assert.equal(collection.movingPrint,false);
  collection.back();
  progress(collection);
  assert.ok(collection.inspecting);
  assert.equal(collection.openAmount,0);
  collection.contents(0);
  progress(collection);
  collection.choose(0);
  collection.choose(2);
  let ready = false;
  let volume = -1;
  collection.assign(() => {
    if (!ready) return false;
    volume = collection.volume;
    return true;
  });
  collection.put();
  progress(collection);
  assert.equal(volume,-1);
  ready = true;
  progress(collection);
  assert.equal(volume,2);
  assert.equal(collection.openAmount,0);
  collection.go(0);
  assert.equal(collection.wanted,0);
  assert.equal(collection.volume,0);
  assert.ok(!collection.spreading);
}

const still = openPrint(true);
assert.equal(still.twirl, 0);
still.spin();
assert.ok(still.twirl < 0);
still.back();
const angle = still.twirl;
still.spin();
assert.equal(still.twirl, angle);

const touch = openPrint();
let transfers = 0;
touch.assign(() => { transfers++; });
touch.placeSpindle(.5,.5);
touch.press(1, 660, 300, 0, 0);
touch.spindle(1, 660, 300, 960, 600, 0);
const mark = touch.twirl;
touch.move(1, 480, 120, 80, 960, 600);
assert.ok(Math.abs(touch.twirl - mark - Math.PI / 2) < .001);
touch.cancel();
assert.equal(transfers,0);
touch.put();
assert.equal(transfers,1);

for (const distance of [0, 8, 24]) {
  const tap = openPrint();
  let puts = 0;
  tap.assign(() => { puts++; });
  tap.press(2, 670, 300, 10, tap.selected);
  tap.disc = tap.selected;
  tap.spindle(2, 670, 300, 960, 600, 10);
  tap.move(2, 670 + distance, 300, 45, 960, 600);
  tap.release(2, 85, tap.selected);
  assert.equal(puts, Number(distance === 0));
}

const deck = new RecordPlayer();
const paper = {} as HTMLCanvasElement;
function fluidProfile(fluid: VinylFluid) {
  const { density, grid: { x, y, area } } = fluid;
  let mass = 0, bottom = 0, edge = 0;
  for (let i=0; i<density.length; i++) {
    assert.ok(density[i] >= -1e-6 && density[i] <= 1+1e-6);
    const volume = area[i] * density[i];
    mass += volume;
    if (y[i] < 0) bottom += volume;
    if (x[i]*x[i]+y[i]*y[i] > .84**2) edge += volume;
  }
  return { mass, bottom: bottom/mass, edge: edge/mass };
}

const psycho = catalogue.findIndex(album => album.id === "psycho");
assert.deepEqual(catalogue[psycho].media, ["rose-fluid", "smoke-fluid"]);
for (const [number, stock] of catalogue[psycho].media.entries()) {
  const reverse = !!number;
  const fluid = new VinylFluid(reverse);
  const initial = fluidProfile(fluid);
  const fps = reverse ? 30 : 60;
  const vertical = (seconds: number) => {
    for (let i=0; i<seconds*fps; i++) fluid.advance(1/fps, 0, -1, 0);
    return fluidProfile(fluid);
  };
  const first = vertical(.5);
  const settled = vertical(9.5);
  assert.ok(first.bottom > initial.bottom && first.bottom < initial.bottom+.04);
  assert.ok(settled.bottom > initial.bottom+.12);
  const table = new RecordPlayer(true);
  fluid.carried = true;
  table.replace({ index: psycho, art: paper, label: paper, print: { stock, number, reverse, fluid } });
  const held = fluid.texture.version;
  table.setPlaying(true);
  table.advance(.1, false);
  assert.equal(held, fluid.texture.version);
  fluid.carried = false;
  const spin = (seconds: number) => {
    for (let i=0; i<seconds*fps; i++) table.advance(1/fps, false);
    return fluidProfile(fluid);
  };
  const starting = spin(.5);
  assert.ok(Math.abs(starting.edge - settled.edge) < .02);
  assert.ok(reverse ? fluid.lag > 0 : fluid.lag < 0);
  const outer = spin(12);
  assert.ok(outer.edge > settled.edge+.09);
  assert.ok(Math.abs(outer.mass/initial.mass-1) < .00001);
  table.setPlaying(false);
  spin(2);
  assert.ok(!fluid.moving);
  const stopped = fluid.texture.version;
  spin(1);
  assert.equal(fluid.texture.version, stopped);
  table.setPlaying(true);
  table.advance(.4, true);
  assert.equal(fluid.texture.version, stopped);
  vertical(.5);
  assert.ok(fluid.texture.version > stopped);
  fluid.texture.dispose();
}

for (const [id, sides] of [
  ["appetite","G/R"],["fire-jericho","A/AA"],["firestarter","A/AA"],["autobahn","B/A"],
  ["china","1/2/1/2"],["sober","A/B/A/B"],["milosc","A/B/A/B"],["enemy","A/B/C/D/E/F"],
] as const) {
  assert.equal(catalogue.find(album => album.id === id)?.sides.join("/"),sides,id);
}

const motor = new RecordPlayer(true);
for (const id of ["technique","enemy","firestarter"]) {
  const index = catalogue.findIndex(album => album.id === id);
  const album = catalogue[index];
  const rpm = id === "firestarter" ? 100 / 3 : 45;
  motor.replace({ index, art: paper, label: paper, print: { stock: album.media[0], number: 0, reverse: false, rpm: album.rpm } });
  motor.setPlaying(true);
  motor.advance(CONFIG.workstation.VINYL.CUE_SECONDS,false);
  assert.ok(Math.abs(motor.angularVelocity*60/(2*Math.PI)+rpm)<1e-8);
  const angle = motor.rotation;
  for (let frame=0; frame<120; frame++) motor.advance(1/rpm/2,false);
  assert.ok(Math.abs(motor.rotation-angle)<1e-7,id);
}

deck.replace({ index: 4, art: paper, label: paper });
const session = launch("d", false, deck);
assert.equal(session.selected, 4);
assert.equal(session.inRoom, 4);
session.go(2);
let changes = 0;
session.assign(() => {
  changes++;
  session.swap();
});
session.put();
assert.equal(changes, 0);
session.inspect();
progress(session);
session.put();
session.put();
assert.equal(changes, 1);
assert.equal(session.inRoom, 2);
assert.equal(session.changing, true);
progress(session, 150);
assert.equal(session.closing, true);
const reserved = new Journey("d", { ...source }, false, false, deck);
reserved.enter({ ...source, portrait: true, x: .6 }, true);
assert.equal(reserved.keyboard, true);
assert.equal(reserved.source.x, .6);
assert.equal(reserved.source.portrait, true);
assert.equal(reserved.selected, 4);

async function checkSleeveSheet() {
  const { columns, size, bleed, source } = shelfLayout;
  const stride = size + 2 * bleed;
  const sheet = sharp("public" + source);
  const info = await sheet.metadata();
  assert(size >= 384 && bleed >= 2 && columns ** 2 >= catalogue.length);
  assert.equal(info.width, columns * stride);
  assert.equal(info.height, info.width);
  for (const [i, album] of catalogue.entries()) {
    const left = i % columns * stride + bleed;
    const top = Math.floor(i / columns) * stride + bleed;
    const crop = sheet.clone().extract({ left, top, width: size, height: size });
    const pixels = (input: sharp.Sharp) => input.resize(24, 24, { fit: "fill" }).removeAlpha().raw().toBuffer();
    const [actual, cover] = await Promise.all([pixels(crop), pixels(sharp("public" + album.file))]);
    const error = actual.reduce((sum, channel, k) => sum + Math.abs(channel - cover[k]), 0);
    assert(error / actual.length < 8, album.id);
  }
}

async function checkCoverLoading() {
  const environment = globalThis as unknown as Record<string, unknown>;
  const oldImage = environment.Image;
  const oldDecode = environment.createImageBitmap;
  let loads = 0;
  let releases = 0;
  let reject = false;
  const bitmap = { close() { releases++; } };
  class TestImage {
    onload?: () => void;
    set src(_url: string) {
      loads++;
      this.onload?.();
    }
  }
  try {
    environment.Image = TestImage;
    environment.createImageBitmap = (data: unknown, opt: ImageBitmapOptions) => {
      assert(data instanceof TestImage);
      assert.equal(opt.imageOrientation, "flipY");
      return reject ? Promise.reject(new Error("unsupported bitmap")) : Promise.resolve(bitmap);
    };
    const cover = photo("/cover.jpg", "A", true);
    assert.equal(loads, 0);
    cover.load();
    cover.load();
    assert.equal(loads, 1);
    assert(!cover.ready());
    assert(cover.decode());
    assert(!cover.decode());
    await Promise.resolve();
    assert(cover.ready());
    assert.equal(cover.texture.image, bitmap);
    assert(!cover.texture.flipY);
    const original = cover.image();
    assert(original instanceof TestImage);
    cover.dispose();
    cover.dispose();
    assert.equal(cover.image(), original);
    assert.equal(releases, 1);

    const closed = photo("/cover.jpg", "B", true);
    closed.load();
    assert(closed.decode());
    closed.dispose();
    await Promise.resolve();
    assert(!closed.ready());
    assert.equal(releases, 2);

    reject = true;
    const fallback = photo("/cover.jpg", "C", true);
    fallback.load();
    assert(fallback.decode());
    await Promise.resolve();
    assert(fallback.ready());
    assert.equal(fallback.texture.image, fallback.image());
    assert(fallback.texture.flipY);
    fallback.dispose();

    environment.createImageBitmap = () => { throw new TypeError("unknown image orientation"); };
    const legacy = photo("/cover.jpg", "Legacy", true);
    legacy.load();
    assert(legacy.decode());
    assert(legacy.ready());
    assert.equal(legacy.texture.image, legacy.image());
    assert(legacy.texture.flipY);
    legacy.dispose();

    const eager = photo("/cover.jpg", "D");
    assert(eager.ready());
    assert(!eager.decode());
    eager.dispose();
  } finally {
    if (oldImage === undefined) delete environment.Image;
    else environment.Image = oldImage;
    if (oldDecode === undefined) delete environment.createImageBitmap;
    else environment.createImageBitmap = oldDecode;
  }
}

Promise.all([checkCoverLoading(), checkSleeveSheet()]).then(() => console.log("Record collection, staged artwork, handoff and playback checks passed."));
