import { Group, Mesh, Vector3, type Object3D } from "three";
import { CONFIG } from "@/config/constants";
import { SKATE } from "@/config/skate";
import { BOARD_LENGTH } from "@/lib/skate/park";
import { BOARD_SHAPE } from "@/config/skateSupport";

const scale = CONFIG.workstation.SKATEBOARD_SIZE.length / BOARD_LENGTH;
const { front, frontY, rear, rearY, track } = BOARD_SHAPE;
const rake = (frontY - rearY) / (front - rear);
const normal = new Vector3(0, rake, 1).normalize();
const lengthwise = new Vector3(0, 1, -rake).normalize();

function splitHanger(mesh: Mesh, hanger: Group) {
  const original = mesh.geometry;
  const index = original.getIndex();
  if (!index) return;
  const positions = original.getAttribute("position");
  const group = Int32Array.from({ length: positions.count }, (_, i) => i);
  function root(i: number) {
    while (group[i] !== i) {
      group[i] = group[group[i]];
      i = group[i];
    }
    return i;
  }
  for (let i = 0; i < index.count; i += 3) {
    const a = root(index.getX(i));
    group[root(index.getX(i + 1))] = a;
    group[root(index.getX(i + 2))] = a;
  }
  mesh.updateMatrix();
  const point = new Vector3();
  const lateral = new Set<number>();
  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrix);
    if (Math.abs(point.x) > track * scale / 2) lateral.add(root(i));
  }
  if (!lateral.size) return;
  const fixed: number[] = [], turning: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const target = lateral.has(root(index.getX(i))) ? turning : fixed;
    target.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  }
  const moving = mesh.clone();
  moving.name += "_Hanger";
  moving.raycast = mesh.raycast;
  moving.geometry = original.clone().setIndex(turning);
  const mount = original.clone().setIndex(fixed);
  mesh.geometry = mount;
  hanger.add(moving);
  return () => {
    mesh.geometry = original;
    mount.dispose();
    moving.geometry.dispose();
  };
}

export function createTruckRig(model: Object3D) {
  const assembly = model.getObjectByName("Skateboard_Assembly");
  const nose = assembly?.getObjectByName("Truck_Nose");
  const tail = assembly?.getObjectByName("Truck_Tail");
  if (!assembly || !nose || !tail) return;
  const deck = new Group();
  deck.add(...assembly.children.slice());
  assembly.add(deck);
  const restore: Array<() => void> = [];
  const pivots = [nose, tail].map((truck, i) => {
    const pivot = new Group(), hanger = new Group();
    pivot.position.set(0, i ? rear : front, i ? -rearY : -frontY).multiplyScalar(scale);
    hanger.position.copy(truck.position).sub(pivot.position);
    hanger.quaternion.copy(truck.quaternion);
    pivot.add(hanger);
    assembly.add(pivot);
    for (const part of truck.children.slice()) {
      if (!(part instanceof Mesh)) continue;
      if (part.name.startsWith("Wheel_")) {
        hanger.add(part);
        restore.push(() => truck.add(part));
      } else {
        const reset = splitHanger(part, hanger);
        if (reset) restore.push(reset);
      }
    }
    return pivot;
  });
  return {
    turn(angle: number) {
      deck.quaternion.setFromAxisAngle(lengthwise, angle * SKATE.ride.trucks.leanRatio);
      pivots[0].quaternion.setFromAxisAngle(normal, angle);
      pivots[1].quaternion.setFromAxisAngle(normal, -angle);
    },
    dispose() {
      for (const reset of restore) reset();
      assembly.remove(deck, ...pivots);
      assembly.add(...deck.children.slice());
    },
  };
}
