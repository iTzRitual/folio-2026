import { MathUtils, Vector3 } from "three";
import { SKATE } from "@/config/skate";
import type { SkateBoard } from "./game";

const lens = SKATE.camera;

export class SkateCamera {
  readonly position = new Vector3();
  readonly target = new Vector3();
  readonly fov = lens.fov;
  private zoom: number = lens.idleZoom;
  private tracking = false;

  update(board: SkateBoard, dt: number, aspect: number) {
    const { target } = this;
    const narrow = Math.max(1, .77 / Math.max(.25, aspect));
    const reset = !this.tracking || Math.abs(target.x - board.x) > .25;
    const follow = reset ? 1 : 1 - Math.exp(-dt * lens.track);
    const speed = Math.min(1, board.speed / SKATE.ride.cruise);
    const height = board.y * lens.jumpFollow + board.ground * (1 - lens.jumpFollow);
    const lead = lens.ahead / narrow;
    target.x += (board.x + board.vx * lead - target.x) * follow;
    target.y += (lens.focus + height - target.y) * follow;
    target.z += (board.z + lens.nearOffset + board.vz * lead - target.z) * follow;
    const zoom = MathUtils.lerp(lens.idleZoom, lens.speedZoom, speed);
    this.zoom = MathUtils.damp(this.zoom, zoom, lens.zoom, dt);
    const distance = this.zoom * narrow;
    this.position.set(target.x, target.y + distance * lens.rise, target.z + distance * lens.distance);
    this.tracking = true;
    return this;
  }
}
