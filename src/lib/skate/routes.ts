import { contains, rampHeight, type Park, type Ramp } from "./park";
import { ride, type SkateBoard } from "./ride";

export class SkateRoutes {
  private readonly bridges: Ramp[];
  private approach?: Ramp;
  private origin?: "desk" | Ramp;
  private backstage = 0;

  constructor(private readonly park: Park) {
    this.bridges = park.ramps.filter(ramp => ramp.kind === "bridge"
      && ramp.profile.some(([, height]) => height >= park.roof.height));
  }

  reset() {
    this.approach = this.origin = undefined;
    this.backstage = 0;
  }

  update(b: SkateBoard) {
    if (b.mode === "bail") {
      this.reset();
      return;
    }
    const monitor = this.park.walls[0];
    if (b.z < monitor.back && (!this.park.gallery || b.y < this.park.gallery.bottom)) {
      this.approach = this.origin = undefined;
      const side = b.x <= monitor.left ? -1 : b.x >= monitor.right ? 1 : 0;
      if (!side) return;
      const crossed = side === -this.backstage;
      this.backstage = side;
      if (crossed) return { name: "Backstage", points: 400 };
      return;
    }
    this.backstage = 0;
    if (b.mode === "air") return;
    if (Math.abs(b.ground - this.park.roof.height) < .0011 && this.park.isRoof(b.x, b.z)) {
      if (this.origin !== "desk" || !this.approach) return;
      this.origin = this.approach;
      this.approach = undefined;
      return { name: "CRT Ascent", points: 350 };
    }
    const bridge = this.bridges.find(ramp => contains(ramp, b.x, b.z)
      && Math.abs(rampHeight(ramp, b.x, b.z) - b.ground) < ride.curb);
    this.approach = bridge;
    if (b.ground > ride.clearance) return;
    const crossed = bridge && this.origin && this.origin !== "desk" && this.origin !== bridge;
    this.origin = "desk";
    if (crossed) return { name: "Rooftop Transfer", points: 650 };
  }
}
