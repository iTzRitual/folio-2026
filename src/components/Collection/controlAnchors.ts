import { Vector3, type Camera, type Group, type Object3D, type Vector2 } from "three";

export class ControlAnchors {
  private readonly point = new Vector3();
  private coverX = .26;
  private coverTop = .16;
  private coverBottom = .79;
  private discX = .74;
  private discTop = .16;
  private discBottom = .79;
  private dirty = true;

  project(group: Group, camera: Camera, spindle: Vector2, inspecting: boolean, last: Object3D) {
    group.updateWorldMatrix(true, false);
    const point = this.point;
    let top = 1, bottom = 0;
    for (let x = -.5; x <= .5; x++) {
      for (let y = -.5; y <= .5; y++) {
        point.set(x,y,0).applyMatrix4(group.matrixWorld).project(camera);
        const v = .5 - .5 * point.y;
        top = Math.min(top, v);
        bottom = Math.max(bottom, v);
      }
    }
    point.setFromMatrixPosition(group.matrixWorld).project(camera);
    const center = .5 + point.x * .5;
    const radius = (bottom - top) * .46;
    if (bottom < top || bottom > 1.15 || top < -.15 || center < 0 || center > 1) return;
    let x = spindle.x, y = spindle.y;
    if (inspecting && last.visible) {
      last.updateWorldMatrix(false, false);
      point.setFromMatrixPosition(last.matrixWorld).project(camera);
      x = (spindle.x + .5 + point.x * .5) * .5;
      y = Math.min(spindle.y, .5 - point.y * .5);
    }
    const discTop = y - radius;
    const discBottom = spindle.y + radius;
    if (Math.abs(center - this.coverX) + Math.abs(top - this.coverTop) + Math.abs(bottom - this.coverBottom) < .00065 &&
      (!inspecting || Math.abs(x - this.discX) + Math.abs(discBottom - this.discBottom) + Math.abs(discTop - this.discTop) < .00065)) return;
    this.coverX = center;
    this.coverTop = top;
    this.coverBottom = bottom;
    if (inspecting) {
      this.discX = x;
      this.discTop = discTop;
      this.discBottom = discBottom;
    }
    this.dirty = true;
  }

  apply(panel: HTMLDialogElement) {
    if (!this.dirty) return;
    this.dirty = false;
    const style = panel.style;
    style.setProperty("--cover-x", (100 * this.coverX).toFixed(2) + "%");
    style.setProperty("--cover-top", (100 * this.coverTop).toFixed(2) + "%");
    style.setProperty("--cover-bottom", (100 * this.coverBottom).toFixed(2) + "%");
    style.setProperty("--disc-x", (100 * this.discX).toFixed(2) + "%");
    style.setProperty("--disc-top", (100 * this.discTop).toFixed(2) + "%");
    style.setProperty("--disc-bottom", (100 * this.discBottom).toFixed(2) + "%");
  }
}
