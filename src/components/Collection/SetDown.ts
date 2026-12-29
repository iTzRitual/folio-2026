import { MathUtils, Quaternion, Vector3, type Mesh, type Scene } from "three";
import { CONFIG } from "@/config/constants";
import { geometry } from "./catalogue";
import { deskLight } from "./pressing";
import type { Journey } from "./journey";
import { type CabinetShot } from "./CabinetShot";
import type { Cut } from "./choreography";

const { smootherstep: ease, lerp } = MathUtils;
const spindle = new Vector3(0,0,1);
const reverseFace = new Quaternion().setFromAxisAngle(new Vector3(0,1,0),Math.PI);

export class SetDown {
  private center = new Vector3();
  private startSleeve = new Vector3();
  private front = new Quaternion();
  private slide = new Vector3();
  private reach = new Vector3();
  private normal = new Quaternion();
  private aim = new Quaternion();
  private rotation = new Quaternion();
  private scale = new Vector3();
  private start = 0;
  private reverse = false;

  take(disc: Mesh, scene: Scene, state: Journey) {
    this.start = state.deck?.rotation ?? 0;
    disc.updateWorldMatrix(true,false);
    disc.parent!.matrixWorld.decompose(this.startSleeve,this.front,this.scale);
    disc.matrixWorld.decompose(this.center,this.normal,this.scale);
    this.reverse = state.turn > .5;
    if (this.reverse) this.normal.multiply(reverseFace);
    scene.add(disc);
  }

  file(cut: Cut, state: Journey, shot: CabinetShot) {
    const t = 1 - state.opened;
    const left = this.startSleeve.x < this.center.x;
    const room = state.edition === "d";
    const draw = ease(t,0,.20);
    const across = ease(t,.135,.438);
    const home = ease(t,.417,.64);
    this.slide.set(left ? -.037 : .56,room ? -.301 : -.221,.545);
    cut.center.lerpVectors(this.startSleeve,this.slide,draw);
    cut.center.lerp(this.slide.set(.544,-.175,.478),across);
    cut.center.lerp(shot.sleeve,home);
    cut.rotation.slerpQuaternions(this.front,shot.orientation,ease(t,.115,.39));
    cut.shade *= 1-draw;
    cut.light = lerp(1,state.kinetic ? deskLight : .4,across);
  }

  frame(out: Vector3, state: Journey, shot: CabinetShot) {
    const position = 1 - state.opened;
    const grab = ease(position,.016,.329);
    const descend = ease(position,.30,geometry.landing.contact);
    this.reach.copy(shot.spindle);
    this.reach.y = .242;
    this.reach.z = .372;
    const shelf = state.edition === "d";
    if (!shelf) this.reach.y += .059;
    out.lerpVectors(this.center,this.reach,grab);
    out.x += (this.startSleeve.x < this.center.x ? 1 : -1) * .039 * Math.sin(Math.PI*grab);
    out.z += .06 * Math.sin(Math.PI*grab);
    out.lerp(shot.spindle,descend);
    out.y += .037 * Math.sin(Math.PI * descend);
  }

  carry(disc: Mesh, state: Journey, shot: CabinetShot) {
    const position = 1 - state.opened;
    const grab = ease(position,.016,.329);
    const descend = ease(position,.30,geometry.landing.contact);
    this.frame(disc.position,state,shot);
    const spin = (state.deck?.rotation ?? 0) - this.start;
    const size = CONFIG.workstation.VINYL.RADIUS / .485;
    this.rotation.copy(shot.camera.quaternion).multiply(this.aim.setFromAxisAngle(spindle,-.31));
    if (this.reverse) this.rotation.multiply(this.aim.setFromAxisAngle(spindle, -this.start));
    disc.quaternion.slerpQuaternions(this.normal,this.rotation,grab);
    this.rotation.copy(shot.turntable).multiply(this.aim.setFromAxisAngle(spindle,-spin));
    disc.quaternion.slerp(this.rotation,descend);
    disc.quaternion.multiply(this.aim.setFromAxisAngle(spindle,spin));
    disc.scale.setScalar(lerp(this.scale.x,size,descend));
    disc.visible = position < geometry.landing.release;
  }
}
