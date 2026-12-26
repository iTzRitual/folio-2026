import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { CONFIG } from "../src/config/constants";
import { SKATE } from "../src/config/skate";
import { SKATE_GRIND } from "../src/config/skateGrind";
import { SKATE_PARK } from "../src/config/skatePark";
import { makeGrindLines } from "../src/lib/skate/edges";
import { advanceGrind, catchGrind, engageGrind } from "../src/lib/skate/grind";
import { SkateInput } from "../src/lib/skate/input";
import { BOARD_LENGTH, contains, createPark, PARK_LANDINGS, profileSegment, rampHeight, rampSlope, type Ramp } from "../src/lib/skate/park";
import { coping, extensionGeometry, railHardware, rampSurface } from "../src/components/Skate/ParkGeometry";
import { boostMarks, turnMarks } from "../src/components/Skate/ParkPrint";
import { deckDissolve } from "../src/components/Skate/Dissolve";
import { spawnBoard } from "../src/lib/skate/ride";

const { drop, bridge } = SKATE_PARK;
const { SKATEBOARD_SIZE } = CONFIG.workstation;
const deck = BOARD_LENGTH;
const scale = deck / SKATEBOARD_SIZE.length;
const axle = deck * SKATE.ride.axleOffset;
const near = (a: number, b: number) => assert(Math.abs(a - b) < 1e-6, `Expected ${b}, measured ${a}`);
const degrees = 180 / Math.PI;
const ray = new Raycaster(new Vector3(0, 1, 0), new Vector3(0, -1, 0));
assert(PARK_LANDINGS.every((t, i) => t >= drop.duration && (!i || t > PARK_LANDINGS[i - 1])));
assert(PARK_LANDINGS[PARK_LANDINGS.length - 1] + drop.rebound < SKATE.presentation.dropDuration);

function asset(url: string) {
  const file = readFileSync("public" + url.split("?")[0]);
  const end = 20 + file.readUInt32LE(12);
  const glb = JSON.parse(file.toString("utf8", 20, end));
  const offset = (a: { bufferView: number; byteOffset?: number }) =>
    file.byteOffset + end + 8 + (glb.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0);
  return (name: string, primitive = 0) => {
    const node = glb.nodes.find((n: { name: string }) => n.name === name);
    const part = glb.meshes[node.mesh].primitives[primitive];
    const vertices = glb.accessors[part.attributes.POSITION], indices = glb.accessors[part.indices];
    assert.equal(vertices.componentType, 5126);
    assert.equal(indices.componentType, 5123);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(file.buffer, offset(vertices), vertices.count * 3), 3));
    geometry.setIndex(Array.from(new Uint16Array(file.buffer, offset(indices), indices.count)));
    if (node.translation) geometry.translate(...node.translation as [number, number, number]);
    geometry.computeBoundingBox();
    return geometry;
  };
}

const w = CONFIG.workstation;
const { desk } = SKATE_PARK;
const boardModel = asset(w.SKATEBOARD_MODEL_URL);
const halfWidth = scale * boardModel("Truck_Nose_Rubber").boundingBox!.max.x;
const boardHeight = scale * (.083 - boardModel("Skateboard_Deck").boundingBox!.min.z);
const speaker = asset(w.SPEAKER_MODEL_URL)("Walnut veneer.001");
const tabletop = asset(w.DESK_MODEL_URL)("Desk_Tabletop");
tabletop.scale(w.DESK_SCALE.x, w.DESK_SCALE.y, w.DESK_SCALE.z).translate(w.DESK_POSITION.x, 0, w.DESK_POSITION.z);
const top = tabletop.boundingBox!;
near(top.max.y, 0);
near(top.min.y, -desk.thickness);
near(top.min.z, desk.back);
near(top.max.z, desk.front);
const padModel = asset(w.MOUSE_PAD_MODEL_URL)("qck-hard", 2);
const keyModel = asset(w.KEYBOARD_MODEL_URL);
const crt = asset(w.CRT_MODEL_URL);
const stand = crt("CRT_Stand");
const supportY = stand.boundingBox!.min.y;
const cover = crt("CRT_Housing"), seam = crt("CRT_CasingSeam");
near(cover.boundingBox!.max.y - supportY, SKATE_PARK.roof.height);
near(cover.boundingBox!.min.y - supportY, SKATE_PARK.tunnel.height);
assert(SKATE_PARK.tunnel.height - boardHeight > .005, "Not enough roof clearance for the fingerboard");
assert(bridge.landing - bridge.lip > seam.boundingBox!.max.y - supportY + .0003);
const deskMesh = new Mesh(tabletop, new MeshBasicMaterial());

{
  const body = new Group();
  const deck = new Mesh(boardModel("Skateboard_Deck"), new MeshBasicMaterial());
  deck.rotation.set(Math.PI / 2, Math.PI / 2, 0, "YXZ");
  deck.scale.setScalar(scale);
  body.add(deck);
  body.position.set(.13, -.2, .4);
  body.rotation.set(.1, -.6, .9);
  const dissolve = deckDissolve();
  const original = deck.material.onBeforeCompile;
  const release = dissolve.bind(body);
  const b = spawnBoard(createPark(false));
  const { points } = dissolve;
  const rebuild = { remaining: 0, end: b.fallEnd };
  const update = () => {
    body.visible = true;
    return dissolve.update(body, b, rebuild);
  };
  const buffers = Object.entries(points.geometry.attributes);
  assert.equal(buffers.reduce((bytes, [, a]) => bytes + a.array.byteLength, 0), 19 * SKATE.fall.flakes);
  const sampled = points.geometry.getAttribute("position");
  assert.equal(sampled.count, SKATE.fall.flakes);
  const size = new Vector3();
  points.geometry.computeBoundingBox();
  points.geometry.boundingBox!.getSize(size);
  assert(size.x > BOARD_LENGTH * .85 && size.x <= BOARD_LENGTH * 1.01 && size.z < .02);
  assert(update() === 1 && !points.visible);
  Object.assign(b, { mode: "fall", fallTime: SKATE.fall.start + .1 });
  update();
  assert(body.visible && points.visible && points.position.equals(body.position));
  b.fallTime = SKATE.fall.end;
  update();
  assert(!body.visible && points.visible && SKATE.fall.duration >= SKATE.fall.end + SKATE.fall.life);
  Object.assign(b, { mode: "ride", fallTime: 0 });
  body.position.set(-.3, .04, .2);
  const { fallTime, fallEnd } = points.material.uniforms;
  for (const end of [SKATE.fall.end, .26]) {
    rebuild.end = end;
    let time = Infinity, coverage = 0;
    for (let frame = 30; frame >= 0; frame--) {
      rebuild.remaining = SKATE.fall.rebuild * frame / 30;
      const shade = update();
      assert(shade >= coverage && shade <= 1);
      assert(fallTime.value < time);
      if (frame) near(fallEnd.value, end);
      if (frame > 0 && frame < 30) assert(points.visible && points.position.equals(body.position));
      if (frame === 30) assert(!body.visible && !points.visible && shade === 0);
      coverage = shade;
      time = fallTime.value;
    }
    assert(body.visible && !points.visible && coverage === 1);
    for (const [name, attribute] of buffers) assert.equal(points.geometry.getAttribute(name), attribute);
  }
  release();
  assert.equal(deck.material.onBeforeCompile, original);
}

{
  const { bounds } = SKATE_PARK;
  const model = extensionGeometry();
  const start = desk.front - desk.endBevel;
  model.translate(0, 0, start);
  model.computeBoundingBox();
  const box = model.boundingBox!;
  near(box.max.y, top.max.y);
  near(box.min.y, top.min.y);
  near(box.min.x, bounds.left);
  near(box.max.x, bounds.right);
  near(box.max.z, bounds.front);
  near(box.min.z, start);
  const points = tabletop.getAttribute("position");
  const flat = Array.from({ length: points.count }, (_, i) => i).filter(i => points.getY(i) === 0);
  near(Math.min(...flat.map(i => points.getZ(i))), bounds.back);
  near(Math.min(...flat.map(i => points.getX(i))), bounds.left);
  near(Math.max(...flat.map(i => points.getX(i))), bounds.right);
  assert(box.max.x < w.RIGHT_WALL_X);
  const panel = new Mesh(model, new MeshBasicMaterial());
  const colors = model.getAttribute("color");
  const edgeRay = new Raycaster(new Vector3(0, 0, 1), new Vector3(0, 0, -1));
  for (const x of [-.61, 0, 1.195]) {
    for (const offset of [.0005, .002, .0035, .01]) {
      ray.ray.origin.set(x, 1, start + offset);
      near(ray.intersectObject(panel)[0].point.y, 0);
      const underneath = ray.intersectObject(deskMesh)[0];
      assert(!underneath || underneath.point.y < -.0001, "Extension overlaps the flat tabletop");
    }
    ray.ray.origin.set(x, 1, bounds.front - .001);
    const lip = ray.intersectObject(panel)[0];
    assert(lip?.face && colors.getX(lip.face.a) > .5, "Missing visible front lip");
    ray.ray.origin.z = bounds.front + .0001;
    assert.equal(ray.intersectObject(panel).length, 0);
    for (const depth of [.001, desk.thickness / 2, desk.thickness - .001]) {
      edgeRay.ray.origin.set(x, -depth, 1);
      const hit = edgeRay.intersectObject(panel)[0];
      assert(hit?.face && hit.face.normal.z > .99, "Open front panel");
      near(hit.point.z, bounds.front);
    }
  }
  ray.ray.origin.set(bounds.left - .0001, 1, bounds.front - .024);
  assert.equal(ray.intersectObject(panel).length, 0);
  ray.ray.origin.x = bounds.left + .0001;
  near(ray.intersectObject(panel)[0].point.y, 0);
}

function checkTransition({ kind, profile }: Ramp) {
  const vertical = kind === "quarter" || kind === "wall";
  const angles = profile.slice(1).map(([u, h], i) => {
    const [prev, y] = profile[i];
    assert(u > prev && h >= 0);
    const angle = Math.atan2(h - y, u - prev);
    assert.equal(profileSegment(profile, (u + prev) / 2), i);
    return angle;
  });
  const ends = [Math.abs(angles[0]), Math.abs(angles.at(-1)!)] as const;
  const entry = Math.min(...ends) * degrees, lip = Math.max(...ends) * degrees;
  if (vertical || kind === "kicker") {
    assert(entry < 1, "The foot of the ramp is tangent to the desk");
    if (vertical) assert(lip > 89.3 && lip < 89.6);
    else assert(lip > 42 && lip < 52);
  }
  if (kind === "bridge") assert(lip < 1, "Bridge ends meet the supporting surface at grade");
  for (let i = 1; i < angles.length; i++) {
    const turn = angles[i] - angles[i - 1];
    if (kind === "bank" && turn < 0 && (!angles[i] || !angles[i - 1])) continue;
    if (vertical || kind === "kicker") assert(turn > 0);
    assert(Math.abs(turn) * degrees < (vertical ? 2 : 5.1), "Abrupt change in surface tangent");
    if (Math.abs(turn) < 1e-7) continue;
    const [a, h] = profile[i - 1], [b, k] = profile[i + 1];
    const radius = Math.hypot(b - a, k - h) / (2 * Math.abs(Math.sin(turn)));
    assert(radius > 2 * axle, "Transition is tighter than a wheelbase");
    const clearance = Math.sqrt(radius ** 2 - axle ** 2) - Math.sqrt(radius ** 2 - (deck / 2) ** 2);
    assert(clearance < .01, "The upswept nose must clear the transition");
  }
}

for (const portrait of [false, true]) {
  const park = createPark(portrait);
  const { spawn, ramps, rails, bounds, walls, groundHeight, roof, tunnel } = park;
  const bridges = ramps.filter(part => part.kind === "bridge");
  const width = halfWidth + .001;
  const monitor = [cover, seam].map(geometry => {
    const mesh = new Mesh(geometry, new MeshBasicMaterial());
    mesh.rotation.y = portrait ? 0 : w.MONITOR_YAW / degrees;
    mesh.position.set(w.MONITOR_POSITION.x, -supportY, w.MONITOR_POSITION.z);
    mesh.updateMatrixWorld();
    return mesh;
  });
  const base = stand.clone().rotateY(monitor[0].rotation.y).translate(w.MONITOR_POSITION.x, -supportY, w.MONITOR_POSITION.z);
  const rear = base.boundingBox!.min.z;
  assert(tunnel.front <= rear && rear - tunnel.front < .001);
  near(walls[0].back, tunnel.front);
  const speakerZ = portrait ? CONFIG.mobile.DESK.SPEAKERS.z : w.RIGHT_SPEAKER_POSITION.z;
  const rightSpeaker = speaker.clone().rotateY(-w.SPEAKER_YAW / degrees).translate(0, 0, speakerZ);
  assert(rightSpeaker.boundingBox!.min.z - tunnel.line > halfWidth + .008);
  assert(tunnel.line - bounds.back > halfWidth + .007);
  assert(tunnel.front - tunnel.line > halfWidth + .025);
  assert(tunnel.right - tunnel.left > deck * 6);
  const pad = portrait ? CONFIG.mobile.DESK.PAD_CENTER : w.MOUSE_PAD_CENTER;
  near(groundHeight(pad.x + .09, pad.z), padModel.boundingBox!.max.y);
  const padMesh = new Mesh(padModel, new MeshBasicMaterial());
  for (const [x, z] of [[.1599, .084], [.15, .12], [.158, .133]]) {
    ray.ray.origin.set(x, 1, z);
    near(groundHeight(pad.x + x, pad.z + z), ray.intersectObject(padMesh)[0]?.point.y ?? 0);
  }
  const chassis = keyModel("Keyboard_Chassis");
  chassis.rotateY(w.KEYBOARD_ROTATION.y / degrees).translate(park.keyX, 0, w.KEYBOARD_POSITION.z);
  const padBounds = padModel.boundingBox!.clone().translate(new Vector3(pad.x, 0, pad.z));
  const fixtures = [...walls.slice(1), ...[padBounds, chassis.boundingBox!].map(({ min, max }) => ({
    name: "Keyboard or mouse pad", left: min.x, right: max.x, back: min.z, front: max.z, height: max.y,
  }))];
  const legends = keyModel("Keyboard_Legends");
  legends.rotateY(w.KEYBOARD_ROTATION.y / degrees).translate(park.keyX, 0, w.KEYBOARD_POSITION.z);
  const keys = legends.getAttribute("position");
  for (let i = 0; i < keys.count; i++) {
    const gap = park.keyboardHeight(keys.getX(i), keys.getZ(i)) - keys.getY(i);
    assert(gap >= 0 && gap < .0007, "Key surface diverges from the printed legends");
  }
  for (const x of [-.08, .055, .185]) {
    for (const z of [-.59, -.543, -.414, -.336, -.265, -.215]) {
      ray.ray.origin.set(x, 1, z);
      assert(park.isRoof(x, z));
      near(groundHeight(x, z), ray.intersectObjects(monitor)[0].point.y);
    }
  }

  for (const marks of [turnMarks(park), boostMarks(park), ...bridges.map(part => boostMarks(park, part))]) {
    const p = marks.getAttribute("position");
    for (let i = 0; i < p.count; i += 3) {
      const a = new Vector3().fromBufferAttribute(p, i);
      const b = new Vector3().fromBufferAttribute(p, i + 1);
      const c = new Vector3().fromBufferAttribute(p, i + 2);
      for (const point of [a, b, c, a.clone().add(b).add(c).divideScalar(3)]) {
        assert(contains(bounds, point.x, point.z), "Route marking beyond the edge of the tabletop");
        const clearance = point.y - groundHeight(point.x, point.z, point.y + .002);
        assert(clearance > .0008 && clearance < .002, "Route marking clips or floats off its surface");
      }
    }
  }

  function route(points: [number, number][]) {
    let y = 0, highest = 0;
    for (let i = 1; i < points.length; i++) {
      const [x0, z0] = points[i - 1], [x1, z1] = points[i];
      const length = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.ceil(length / .001);
      for (let j = 0; j <= steps; j++) {
        const x = j === steps ? x1 : x0 + (x1 - x0) * j / steps;
        const z = j === steps ? z1 : z0 + (z1 - z0) * j / steps;
        const next = groundHeight(x, z, y + .02);
        assert(next - y < .02, `Step at ${x} ${z}`);
        y = next;
        highest = Math.max(y, highest);
        for (const side of [-width, 0, width]) {
          const px = x + (z1 - z0) * side / length, pz = z - (x1 - x0) * side / length;
          assert(contains(bounds, px, pz), `Outside desk at ${px} ${pz}`);
          for (const wall of walls) {
            assert(!contains(wall, px, pz) || y + .001 >= wall.height, `Blocked by ${wall.name} at ${px} ${pz}`);
          }
          for (const bridgeRamp of bridges) {
            if (!contains(bridgeRamp, px, pz)) continue;
            if (contains(bridgeRamp, x, z) && rampHeight(bridgeRamp, x, z) > y + .001) {
              const overhead = rampHeight(bridgeRamp, px, pz) - y;
              assert(overhead > bridge.thickness + .013, "Not enough underpass clearance");
            }
          }
        }
      }
    }
    return { highest, y };
  }

  const approach: [number, number][] = [[spawn.x, spawn.z], [1.035, spawn.z], [1.112, -.14], [1.18, -.232]];
  const crossing = route([...approach, [1.18, -.31], [-.581, -.31]]);
  near(crossing.highest, bridge.landing);
  near(crossing.y, 0);
  const passage = portrait ? -.493 : -.29;
  const loop = route([[spawn.x, spawn.z], [passage, spawn.z], [passage, tunnel.line + .06],
    [passage + .016, tunnel.line + .02], [passage + .06, tunnel.line], [.74, tunnel.line],
    [.821, tunnel.line + .023], [.89, -.585], [.915, -.505], [.915, spawn.z], [spawn.x, spawn.z]]);
  assert(loop.highest < .08, "The lower route passes under the CRT bridge");
  const wall = route([...approach, [1.18, bounds.back]]);
  near(wall.y, SKATE_PARK.wallRise);
  assert(park.wallRide(1.18, bounds.back));
  near(route([[-.568, -.512], [bounds.left, -.512]]).y, SKATE_PARK.cabinetQuarter.height);
  near(route([[-.58, -.041], [bounds.left, -.041]]).y, 0);
  near(route([[.877, spawn.z], [.877, bounds.front]]).y, 0);
  near(route([[spawn.x, spawn.z], [bounds.right, spawn.z]]).y, .107);
  near(route([[-.4, .295], [bounds.right, .295]]).highest, .159);
  near(route([[.91, .295], [bounds.left, .295]]).highest, .126);

  const lines = makeGrindLines(park);
  assert.deepEqual(lines.filter(line => line.rail).map(line => line.rail), rails);
  const copings = ramps.filter(part => ["wall", "quarter", "kicker"].includes(part.kind));
  assert.deepEqual(lines.filter(line => line.kind === "coping").map(line => line.ramp), copings);
  for (const ramp of ramps.filter(r => r.kind === "bank" || r.kind === "kicker" || r.kind === "bridge")) {
    for (const inside of [-1, 1]) {
      assert(lines.some(line => line.ramp === ramp && line.kind === "edge" && line.inside === inside));
    }
  }
  for (const line of lines) {
    const { rail, ramp, kind, axis, cross, length, start, end, positionAt, distanceAlong, heightAt, slopeAt } = line;
    assert(length >= deck && end > start);
    if (kind === "edge" && ramp?.kind === "quarter" && ramp.back < spawn.z && ramp.front > spawn.z) {
      assert(Math.abs(cross - rails[0].z1) > SKATE_GRIND.edgeRadius, "Quarter catches a rider exiting Low Rail");
    }
    near(positionAt(-1), start);
    near(positionAt(length + 1), end);
    near(distanceAlong(start - 1), 0);
    near(distanceAlong(end + 1), length);
    for (const direction of [-1, 1]) {
      const b = spawnBoard(park), input = new SkateInput();
      input.set("up", true);
      const s = direction > 0 ? start : end;
      const slope = slopeAt(s);
      b[axis] = s;
      b[axis === "x" ? "z" : "x"] = cross;
      b.speed = SKATE.ride.cruise;
      const speed = direction * b.speed / Math.hypot(1, slope);
      b[axis === "x" ? "vx" : "vz"] = speed;
      b.heading = b.yaw = Math.atan2(-b.vz, b.vx);
      b.y = heightAt(s);
      b.ground = rail?.base ?? b.y;
      b.mode = rail ? "air" : "ride";
      b.vy = rail ? -SKATE.ride.grindSpeed : speed * slope;
      const grind = catchGrind(lines, b, input, false);
      assert(grind && grind.line === line, `Could not catch ${line.name} at ${s}`);
      engageGrind(grind, b, park);
      const steps = Math.ceil(3 * length / (b.speed * SKATE.ride.tick));
      for (let i = 0; i < steps; i++) if (advanceGrind(grind, b, input, park)) break;
      near(b[axis], direction > 0 ? end : start);
      near(b.y, heightAt(b[axis]));
    }
    const geometry = rail ? railHardware(rail, rail.base, groundHeight)
      : kind === "coping" ? coping(ramp!) : rampSurface(ramp!, park);
    const mesh = new Mesh(geometry, new MeshBasicMaterial());
    const boundary = kind === "edge" ? ramp!.profile.filter(([s]) => s >= start && s <= end).map(([s]) => s) : [start, end];
    near(boundary[0], start);
    near(boundary.at(-1)!, end);
    for (let i = 1; i < boundary.length; i++) {
      const a = boundary[i - 1], b = boundary[i];
      const dh = heightAt(b) - heightAt(a);
      near(distanceAlong(b) - distanceAlong(a), Math.hypot(b - a, dh));
      near(slopeAt((a + b) / 2), dh / (b - a));
    }
    for (let i = 0; i < 80; i++) {
      const distance = length * (i + .5) / 80;
      const s = positionAt(distance);
      near(distanceAlong(s), distance);
      const x = axis === "x" ? s : cross, z = axis === "z" ? s : cross, y = heightAt(s);
      assert(park.supported(x, z));
      const slope = slopeAt(s), reach = deck / (2 * Math.hypot(1, slope));
      for (const tip of [-reach, reach]) {
        for (const side of [-halfWidth, halfWidth]) {
          const px = x + (axis === "x" ? tip : side), pz = z + (axis === "z" ? tip : side);
          for (const wall of walls) {
            assert(y + tip * slope >= wall.height || !contains(wall, px, pz),
              `${line.name} passes through ${wall.name} at ${px}, ${pz}`);
          }
        }
      }
      ray.ray.origin.set(x, 1, z);
      const hit = ray.intersectObject(mesh)[0];
      assert(hit?.face, `Grind outside ${line.name} at ${x}, ${z}`);
      near(hit.point.y, y);
      if (!ramp) continue;
      near(groundHeight(x, z), y);
      const inside = line.inside!;
      assert(inside === 1 || inside === -1);
      const dx = axis === "z" ? inside : 0, dz = axis === "x" ? inside : 0;
      assert(contains(ramp, x + dx * width, z + dz * width));
      if (kind === "coping") {
        assert(rampHeight(ramp, x + dx * width, z + dz * width) < y);
        continue;
      }
      assert(!contains(ramp, x - dx * width, z - dz * width));
      const tint = geometry.getAttribute("color");
      assert([hit.face.a, hit.face.b, hit.face.c].every(j => tint.getX(j) > .6), "Unmarked grind edge");
      assert(y - groundHeight(x - dx * width, z - dz * width) >= SKATE.ride.curb,
        `Unexposed ${line.name} at ${x}, ${z}`);
      near(slopeAt(s), rampSlope(ramp, x, z));
      if (ramp.kind === "quarter" || ramp.kind === "wall") assert(Math.abs(slopeAt(s)) <= Math.sqrt(3));
    }
    geometry.dispose();
    mesh.material.dispose();
  }

  for (const part of ramps) {
    assert(PARK_LANDINGS[part.drop] > 0);
    checkTransition(part);
    const geometry = rampSurface(part, park);
    const mesh = new Mesh(geometry, new MeshBasicMaterial());
    const profile = part.profile;
    for (const prop of fixtures) {
      const left = Math.max(prop.left, part.left), right = Math.min(prop.right, part.right);
      const back = Math.max(prop.back, part.back), front = Math.min(prop.front, part.front);
      if (right < left || front < back) continue;
      assert.equal(part.kind, "bridge", `Ramp intersects ${prop.name}`);
      const low = Math.min(rampHeight(part, left, back), rampHeight(part, right, front));
      assert(low - bridge.thickness > prop.height + .003, `Insufficient clearance over ${prop.name}`);
    }
    const position = geometry.getAttribute("position");
    const indices = geometry.index!.array;
    for (let i = 0; i < indices.length; i += 3) {
      const triangle = [indices[i], indices[i + 1], indices[i + 2]];
      assert(triangle.some(j => position.getY(j) > .0001), "Coplanar ramp bottom over the desk");
      if (part.kind === "bank" || part.kind === "kicker") {
        for (const shared of [.433, .656]) {
          assert(triangle.some(j => Math.abs(position.getX(j) - shared) > 1e-6), "Coincident transfer caps");
        }
      }
    }
    if (profile.some(([, y]) => y >= roof.height)) {
      mesh.material.side = DoubleSide;
      const x = part.left > 0 ? part.left + .006 : part.right - .006;
      for (const t of [.05, .25, .5, .75, .95]) {
        const z = part.back + (part.front - part.back) * t;
        ray.ray.origin.set(x, 1, z);
        const hits = ray.intersectObject(mesh);
        const surface = ray.intersectObjects(monitor)[0].point.y;
        assert(hits.length >= 2 && hits.at(-1)!.point.y > surface + .0003);
        near(hits[0].point.y, groundHeight(x, z));
      }
    }
    if (part.kind === "wall" || part.kind === "quarter" || part.kind === "kicker") {
      const rim = coping(part);
      rim.computeBoundingBox();
      near(rim.boundingBox!.max.y, Math.max(profile[0][1], profile.at(-1)![1]));
      if (part.kind === "wall") {
        assert(rim.boundingBox!.max.y < w.ARTWORK_RONALDO_POSITION.y - w.ARTWORK_RONALDO_SIZE.y / 2);
        assert(rim.boundingBox!.min.z > w.WINDOW_POSITION.z - .07 + w.WALL_SIZE.z / 2);
        assert(rim.boundingBox!.max.x < w.RIGHT_WALL_X);
        near(part.back, bounds.back);
        assert(part.right - part.left >= 4 * deck);
      }
    }
    for (let i = 1; i < profile.length; i++) {
      const [u0, h0] = profile[i - 1], [u1, h1] = profile[i];
      for (const t of [.2, .5, .8]) {
        const u = u0 + (u1 - u0) * t;
        const x = part.axis === "x" ? u : part.left + (part.right - part.left) * t;
        const z = part.axis === "x" ? part.back + (part.front - part.back) * t : u;
        ray.ray.origin.set(x, 1, z);
        const [hit] = ray.intersectObject(mesh);
        assert(hit && hit.face && hit.face.normal.y > 0);
        if (part.kind === "quarter" || part.kind === "wall" || part.kind === "kicker") {
          assert(hit.normal && hit.normal.angleTo(hit.face.normal) * degrees < 2, "Shading drift along transition");
        }
        const height = rampHeight(part, x, z);
        near(rampSlope(part, x, z), (h1 - h0) / (u1 - u0));
        near((hit.point.y - height) * hit.face.normal.y, 0);
        near(groundHeight(x, z, height + 1e-6), height);
      }
    }
    geometry.dispose();
    mesh.material.dispose();
  }
  for (const rail of rails) {
    const floor = groundHeight((rail.x1 + rail.x2) / 2, rail.z1);
    near(rail.base, floor);
    const model = railHardware(rail, floor, groundHeight);
    model.computeBoundingBox();
    const box = model.boundingBox!;
    const points = model.getAttribute("position");
    for (let i = 0; i < points.count; i++) {
      if (points.getY(i) < floor + .0005) near(points.getY(i), groundHeight(points.getX(i), points.getZ(i)));
    }
    near(box.min.x, rail.x1);
    near(box.max.x, rail.x2);
    if (rail.name === "Low Rail") assert(box.max.z < spawn.z - width, "Spawn line clips the low rail");
    if (rail.name === "Back Rail") {
      const quarter = ramps.find(ramp => ramp.kind === "wall")!;
      assert(box.min.z > quarter.front + .003 && box.max.z < bridge.back - .003);
      assert(rail.x2 > quarter.left + deck);
      assert(rail.x1 > walls.find(wall => wall.name === "RightSpeaker")!.right + width);
      const passage = new Mesh(model, new MeshBasicMaterial({ side: DoubleSide }));
      for (const center of [.915, 1.015]) {
        for (const offset of [-width, 0, width]) {
          ray.ray.origin.set(center + offset, 0, rail.z1);
          ray.ray.direction.set(0, 1, 0);
          const hit = ray.intersectObject(passage)[0];
          assert(hit && hit.point.y > boardHeight + .02, "Back rail support blocks the approach");
        }
      }
      ray.ray.direction.set(0, -1, 0);
      passage.material.dispose();
    }
    assert(Math.abs(box.max.y - rail.y) < .001);
    assert(rail.y > floor && rail.x2 - rail.x1 > deck);
    model.dispose();
  }
}
console.log("PASS: both layouts have continuous ramp profiles, working underpasses and grind lines matching the visible geometry.");
