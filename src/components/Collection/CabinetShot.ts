import { Group, Mesh, MeshBasicMaterial, Euler, MathUtils, Matrix4, PerspectiveCamera, Quaternion, Vector3, type Camera, type Object3D } from "three";
import { CONFIG } from "@/config/constants";
import { catalogue, geometry } from "./catalogue";
import type { Journey } from "./journey";

const { lerp, smoothstep, smootherstep, degToRad } = MathUtils;
const { RECORD_SIZE } = CONFIG.workstation;
const diagonal = new Vector3(1, 1, 1);

type PlatterPath = {
  frame(out: Vector3, state: Journey, shot: CabinetShot): void;
};

export class CabinetShot {
  readonly spindle = new Vector3(.155,.066,.016);
  readonly turntable = new Quaternion();
  readonly joinery = new Group();
  private timber = new MeshBasicMaterial({ colorWrite: false });
  readonly camera = new PerspectiveCamera(35, 1, .001, 50);
  readonly sleeve = new Vector3(.457, -.068, .095);
  readonly orientation = new Quaternion().setFromEuler(new Euler(0, Math.PI / 2, 0));
  private readonly origin = new Vector3();
  private readonly look = new Vector3();
  private readonly goal = new Vector3();
  private readonly destination = new Vector3();
  private readonly axis = new Quaternion();
  private readonly basis = new Matrix4();
  private readonly inverse = new Matrix4();
  private readonly initial = new PerspectiveCamera();
  private readonly props = new Map<Object3D, boolean>();
  private cabinet?: Object3D;
  private cover?: Object3D;
  private platter?: Object3D;
  private spinning = true;
  private visible = true;
  private world?: PerspectiveCamera;

  constructor(private state: Journey) {}

  prepare(room: Group) {
    const cabinet = room.getObjectByName("MusicCabinet");
    if (!cabinet) return;
    this.joinery.clear();
    cabinet.updateWorldMatrix(true,true);
    this.inverse.copy(cabinet.matrixWorld).invert();
    cabinet.children[0]?.traverse(object => {
      if (!(object instanceof Mesh) || !/^Reference.walnut/.test(object.name)) return;
      const wood = new Mesh(object.geometry,this.timber);
      wood.matrixAutoUpdate = false;
      wood.matrix.multiplyMatrices(this.inverse,object.matrixWorld);
      wood.renderOrder = -2;
      this.joinery.add(wood);
    });
  }

  private bind(room: Group) {
    this.cabinet = room.getObjectByName("MusicCabinet");
    if (!this.cabinet) return;
    this.cover = room.getObjectByName("FeaturedRecord");
    this.platter = room.getObjectByName("VinylRecord");
    if (this.platter) this.spinning = this.platter.visible;
    if (this.cover) this.visible = this.cover.visible;
    if (!this.joinery.children.length) this.prepare(room);
    if (this.state.edition === "d") {
      this.cabinet.children[0]?.traverse(object => {
        if (/^(Sleeve.folded|Photographic.collection|The.Prodigy|Pressed.twelve)/.test(object.name)) {
          this.props.set(object, object.visible);
        }
      });
    }
  }

  update(main: Camera, room: Group, move: PlatterPath, liveShelf = false) {
    const { state, camera, initial, origin, destination, goal, look } = this;
    if (!(main instanceof PerspectiveCamera)) return false;
    if (!this.cabinet?.parent) this.bind(room);
    const cabinet = this.cabinet;
    if (!cabinet) return false;
    cabinet.updateWorldMatrix(true, false);
    this.world = main;
    initial.position.copy(main.position);
    initial.quaternion.copy(main.quaternion);
    initial.fov = main.fov;
    initial.zoom = main.zoom;
    initial.projectionMatrix.copy(main.projectionMatrix);
    initial.projectionMatrixInverse.copy(main.projectionMatrixInverse);
    this.inverse.copy(cabinet.matrixWorld).invert();
    if (this.platter && state.changing) {
      this.platter.updateWorldMatrix(true,false);
      this.basis.multiplyMatrices(this.inverse,this.platter.matrixWorld);
      this.basis.decompose(this.spindle,this.turntable,diagonal);
      this.platter.visible = (state.deck?.loaded ?? this.spinning) && 1 - state.opened >= geometry.landing.contact;
      state.deck?.cue(1-state.opened);
    }
    if (this.cover) {
      const print = this.cover.getObjectByName("RecordSleeve");
      if (print) {
        print.updateWorldMatrix(true, false);
        this.basis.multiplyMatrices(this.inverse, print.matrixWorld);
        this.basis.decompose(this.sleeve, this.orientation, diagonal);
        if (!state.kinetic) {
          this.sleeve.addScaledVector(look.set(0, 0, 1).applyQuaternion(this.orientation), -.5 * catalogue[state.inRoom].depth * RECORD_SIZE);
        }
      }
      this.cover.visible = (liveShelf || state.opened <= .001) && this.visible;
    }
    for (const [object, wasVisible] of this.props) object.visible = (liveShelf || !state.opened) && wasVisible;
    main.updateWorldMatrix(true, false);
    this.basis.multiplyMatrices(this.inverse, main.matrixWorld).decompose(origin, this.axis, diagonal);
    const aspect = main.aspect;
    const portrait = 1 - smoothstep(aspect, .58, 1.24);
    const shelf = state.edition === "d";
    const motion = smootherstep(state.opened, 0, shelf ? .93 : .88);
    if (shelf) {
      destination.set(.365 - .12 * portrait, -.097 + .038 * portrait, 1.22);
      goal.set(.071 + .129 * portrait, -.20 - .136 * portrait, .312);
    } else {
      destination.set(.028 + .22 * portrait, .392 + .18 * portrait, 1.20 + .03 * portrait);
      goal.set(.446 - .214 * portrait, .176 - .045 * portrait, .052);
    }
    const arc = Math.sin(motion * Math.PI);
    camera.position.lerpVectors(origin, destination, motion);
    camera.position.x -= arc * (shelf ? .077 : .18);
    camera.position.z += arc * (shelf ? .122 : .19);
    camera.position.y += arc * (shelf ? .11 : .125);
    look.set(0, 0, -.77).applyQuaternion(this.axis).add(origin).lerp(goal, motion);
    look.x -= arc * (.194 - .035 * portrait);
    const setDown = state.changing
      ? smootherstep(state.opened,.035,.375) * (1-smootherstep(state.opened,.40,.91)) : 0;
    if (setDown) {
      destination.set(.362, .604 + .041 * portrait, .461 + .112 * portrait);
      camera.position.lerp(destination,setDown);
      goal.copy(this.spindle);
      goal.x -= .012;
      goal.y += .059;
      look.lerp(goal,setDown);
    }
    const endFov = shelf ? lerp(34.1, 54, portrait) : lerp(40, 48, portrait);
    camera.fov = lerp(lerp(main.getEffectiveFOV(), endFov, motion),lerp(39,59,portrait),setDown);
    const t = 1 - state.opened;
    const track = state.changing ? smootherstep(t,.008,.194) * (1-smootherstep(t,.515,.78)) : 0;
    if (track) {
      move.frame(goal,state,this);
      look.lerp(goal,track);
      const safe = .199 / (Math.tan(degToRad(camera.fov)*.5)*Math.min(aspect,1)) + .074;
      const back = Math.max(0,safe-camera.position.distanceTo(goal));
      destination.copy(camera.position).sub(goal).normalize();
      camera.position.addScaledVector(destination,back*track);
    }
    camera.lookAt(look);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    main.position.copy(camera.position).applyMatrix4(cabinet.matrixWorld);
    main.quaternion.setFromRotationMatrix(this.basis.extractRotation(cabinet.matrixWorld)).multiply(camera.quaternion);
    if (main.parent) {
      main.parent.worldToLocal(main.position);
      main.quaternion.premultiply(main.parent.getWorldQuaternion(this.axis).invert());
    }
    main.fov = camera.fov;
    main.zoom = 1;
    main.updateProjectionMatrix();
    main.updateMatrixWorld(true);
    return true;
  }

  restore() {
    const { world, initial } = this;
    if (!world) return;
    world.position.copy(initial.position);
    world.quaternion.copy(initial.quaternion);
    world.fov = initial.fov;
    world.zoom = initial.zoom;
    world.projectionMatrix.copy(initial.projectionMatrix);
    world.projectionMatrixInverse.copy(initial.projectionMatrixInverse);
    world.updateMatrixWorld(true);
    this.world = undefined;
  }

  release() {
    this.restore();
    if (this.cover) this.cover.visible = this.visible;
    if (this.platter) this.platter.visible = this.state.deck?.loaded ?? this.spinning;
    if (this.cabinet) this.state.deck?.cue(1);
    for (const [object, original] of this.props) object.visible = original;
  }

  dispose() {
    this.release();
    this.props.clear();
    this.joinery.clear();
    this.timber.dispose();
  }
}

export function atFrame(out: Vector3, camera: PerspectiveCamera, u: number, v: number, height: number) {
  const size = RECORD_SIZE / height;
  const depth = size / (2 * Math.tan(degToRad(camera.fov) * .5));
  return out.set((u - .5) * size * camera.aspect, (.5 - v) * size, -depth)
    .applyQuaternion(camera.quaternion).add(camera.position);
}
