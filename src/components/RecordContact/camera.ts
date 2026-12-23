import { MathUtils, Matrix4, Vector3 } from "three";
import { createRef } from "react";
import type { Journey } from "@/context/SceneJourneyContext";
import { RecordPlayer } from "@/lib/recordPlayer";
import { DEFAULT_RECORD_FRAME, type RecordFrame } from "@/config/recordFrame";
import { CONFIG } from "@/config/constants";
import { workstationToScreen } from "@/lib/workstationFrame";

export function createRecordJourney(reduced: boolean, messages = false): Journey {
  const end = new Vector3();
  const aim = new Vector3();
  const focus = new Vector3();
  const matrix = new Matrix4();
  let scroll = 0;
  let framing = DEFAULT_RECORD_FRAME;
  const contact: NonNullable<Journey["contact"]> = {
    seek(value: number) { scroll = value; },
    setFraming(value: RecordFrame) { framing = value; },
    getFraming: () => framing,
    links: createRef<HTMLDivElement>(),
    alternatePrint: createRef<HTMLImageElement>(),
    messages: messages ? createRef<HTMLDivElement>() : undefined,
    exitView: null,
    arrival: 1,
    progress: 0,
    player: new RecordPlayer(),
    reduced,
  };
  let previous: Parameters<Journey["frame"]>[2]["workstation"] | undefined;
  let previousScale = 0;
  let previousPortrait = false;
  return {
    contact,
    frame(camera, crt, settings, width, portrait, delta) {
      const requested = contact.exitView ? 1 : scroll;
      const scale = width / crt.screenWidth;
      if (!reduced && contact.arrival < 1) {
        contact.arrival = Math.min(1,contact.arrival + delta / .61);
        const recoil = Math.sin(contact.arrival * 2 * Math.PI) * (1-contact.arrival) ** 2;
        camera.position.z -= scale * .021 * recoil;
      }
      const u = contact.exitView ? 1 : reduced ? Number(requested > .5) :
        MathUtils.damp(contact.progress, requested, 12, Math.min(delta, .075));
      contact.progress = Math.abs(u - requested) < .0001 ? requested : u;
      const uCamera = Math.min(1, contact.progress / .94);
      const t = uCamera + uCamera * uCamera * (1 - uCamera);
      const zoom = MathUtils.lerp(1, Math.tan(MathUtils.degToRad(camera.fov / 2)) /
        Math.tan(MathUtils.degToRad(framing.fov / 2)), t);
      if (camera.zoom !== zoom) {
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
      }
      if (!t) return;
      const w = settings.workstation;
      if (previous !== w || previousScale !== scale || previousPortrait !== portrait) {
        previous = w;
        previousScale = scale;
        previousPortrait = portrait;
        matrix.makeTranslation(0, 0, CONFIG.workstation.PLANE_Z)
          .multiply(new Matrix4().makeScale(scale, scale, scale))
          .multiply(workstationToScreen(crt, portrait ? { ...w, monitorYaw: 0 } : w))
          .multiply(new Matrix4().makeTranslation(0, crt.supportY + w.deskPosition.y, 0));
      }
      const { x, y, z } = w.cabinetPosition;
      const narrow = 1 - MathUtils.smoothstep(camera.aspect, .52, 1.42);
      const phone = 1 - MathUtils.smoothstep(camera.aspect, .37, .6);
      const bend = 4 * t * (1 - t);
      const rise = MathUtils.smootherstep(contact.progress, .62, .99);
      const pan = CONFIG.workstation.PAPER.REACH_PAN * MathUtils.smootherstep(contact.progress, .37, .655) *
        (1 - MathUtils.smootherstep(contact.progress, .69, .975));
      end.set(
        x - .26 - .48 * narrow - pan + framing.xCm / 100,
        y + .341 + .215 * narrow + .085 * rise + framing.yCm / 100,
        z + .402 - .151 * narrow + framing.zCm / 100,
      ).applyMatrix4(matrix);
      aim.set(
        x - .003 - .133 * narrow - pan + framing.targetXCm / 100,
        y + .003 + .068 * narrow + rise * (.063 - .065 * narrow) + framing.targetYCm / 100,
        z + .066 - .009 * narrow - .045 * phone + framing.targetZCm / 100,
      ).applyMatrix4(matrix);
      focus.set(0,0,-1).applyQuaternion(camera.quaternion).multiplyScalar(scale * .86).add(camera.position);
      focus.lerp(aim, t + .12 * bend);
      camera.position.lerp(end, t);
      camera.position.x -= scale * .145 * bend;
      camera.position.y += scale * .074 * bend;
      camera.position.z += scale * .09 * bend;
      camera.lookAt(focus);
      if (framing.roll) camera.rotateZ(MathUtils.degToRad(framing.roll) * t);
    },
  };
}
