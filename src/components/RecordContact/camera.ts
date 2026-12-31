import { MathUtils, Matrix4, Vector3 } from "three";
import { createRef } from "react";
import type { Journey } from "@/context/SceneJourneyContext";
import { RecordPlayer } from "@/lib/recordPlayer";
import { DEFAULT_RECORD_FRAME, type RecordFrame } from "@/config/recordFrame";
import { paperDrag, paperEdgeX } from "./letterPose";
import { CONFIG } from "@/config/constants";
import { workstationToScreen } from "@/lib/workstationFrame";

export function contactTarget(progress: number, reduced: boolean) {
  return reduced ? Number(progress > .5) : progress;
}

export function createRecordJourney(reduced: boolean, messages = false): Journey {
  const paper = CONFIG.workstation.PAPER;
  const shot = CONFIG.workstation.CABINET_VIEW;
  const player = new RecordPlayer(true);
  const cabinet = {
    wanted: false, amount: 0, ready: false,
    approach(value: boolean) {
      this.wanted = value;
      if (value && contact.progress === 1) this.amount = 1;
    },
  };
  const end = new Vector3();
  const aim = new Vector3();
  const focus = new Vector3();
  const matrix = new Matrix4();
  let scroll = 0;
  let framing = DEFAULT_RECORD_FRAME;
  const contact: NonNullable<Journey["contact"]> = {
    cabinet,
    seek(value: number) { scroll = contactTarget(value, reduced); },
    setFraming(value: RecordFrame) { framing = value; },
    getFraming: () => framing,
    links: createRef<HTMLDivElement>(),
    alternatePrint: createRef<HTMLImageElement>(),
    messages: messages ? createRef<HTMLDivElement>() : undefined,
    exitView: null,
    arrival: 1,
    progress: 0,
    player,
    musicHost: createRef<HTMLDialogElement>(),
    back: createRef<HTMLButtonElement>(),
    reduced,
  };
  let previous: Parameters<Journey["frame"]>[2]["workstation"] | undefined;
  let previousScale = 0;
  let previousPortrait = false;
  let albumFraming = 0;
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
      const dt = Math.min(delta, .075);
      const step = dt * paper.MAX_SPEED;
      const u = contact.exitView || reduced ? requested :
        MathUtils.clamp(MathUtils.damp(contact.progress, requested, 12, dt),
          contact.progress - step, contact.progress + step);
      const wasReading = contact.progress === 1;
      contact.progress = Math.abs(u - requested) < .0001 ? requested : u;
      if ((!wasReading && contact.progress === 1) || contact.exitView) {
        cabinet.wanted = false;
        cabinet.amount = 0;
      }
      const selected = Number(player.hasAlbum);
      albumFraming = reduced || !cabinet.amount ? selected :
        MathUtils.damp(albumFraming, selected, shot.REFRAME, dt);
      const show = Number(cabinet.wanted);
      const change = dt / shot.DURATION;
      cabinet.amount = reduced ? show : MathUtils.clamp(show, cabinet.amount - change, cabinet.amount + change);
      cabinet.ready = cabinet.amount === 1 && contact.progress === 0;
      const weight = MathUtils.smootherstep(cabinet.amount, 0, 1);
      const uCamera = Math.min(1, contact.progress / .94);
      const t = uCamera + uCamera * uCamera * (1 - uCamera);
      const base = Math.tan(MathUtils.degToRad(camera.fov / 2));
      const shelfZoom = weight ? MathUtils.lerp(1, base / Math.tan(MathUtils.degToRad(shot.FOV / 2)), weight) : 1;
      const zoom = MathUtils.lerp(shelfZoom, base / Math.tan(MathUtils.degToRad(framing.fov / 2)), t);
      if (camera.zoom !== zoom) {
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
      }
      if (!t && !weight) return;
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
      if (weight) {
        const { EYE, PHONE, LOOK, FOV, HEIGHT, WIDTH, NARROW_WIDTH, ARC } = shot;
        const tall = 1 - MathUtils.smootherstep(camera.aspect, .55, 1.18);
        const span = MathUtils.lerp(WIDTH, NARROW_WIDTH, tall);
        const distance = Math.max(HEIGHT, span / camera.aspect) / (2 * Math.tan(MathUtils.degToRad(FOV / 2)));
        const panel = 1 - MathUtils.smootherstep(camera.aspect, PHONE.fullPanel, PHONE.clearPanel);
        const lower = MathUtils.lerp(PHONE.idle, PHONE.album, albumFraming);
        aim.set(x + MathUtils.lerp(LOOK.x, PHONE.look, tall), y + LOOK.y - lower * panel, z + LOOK.z);
        end.copy(aim);
        end.x += distance * MathUtils.lerp(EYE.x, PHONE.x, tall);
        end.y += distance * MathUtils.lerp(EYE.y, PHONE.y, tall);
        end.z += distance * MathUtils.lerp(EYE.z, PHONE.z, tall);
        end.applyMatrix4(matrix);
        aim.applyMatrix4(matrix);
        focus.set(0,0,-1).applyQuaternion(camera.quaternion).multiplyScalar(scale * distance).add(camera.position);
        focus.lerp(aim, weight);
        camera.position.lerp(end, weight);
        camera.position.y += scale * ARC * Math.sin(Math.PI * weight);
        camera.lookAt(focus);
        if (!t) return;
      }
      const narrow = 1 - MathUtils.smoothstep(camera.aspect, .52, 1.42);
      const phone = 1 - MathUtils.smoothstep(camera.aspect, .37, .6);
      const bend = 4 * t * (1 - t);
      const rise = MathUtils.smootherstep(contact.progress, .62, .99);
      const pan = paper.REACH_PAN * MathUtils.smootherstep(contact.progress, .37, .655) *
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
      const follow = MathUtils.smootherstep(contact.progress, paper.TRACK_START, paper.TOUCH) *
        (1 - MathUtils.smootherstep(contact.progress, paper.TRACK_RELEASE, paper.LIFT_END));
      if (follow > 0) {
        const { aspect, weight } = portrait ? paper.TRACK_PORTRAIT : paper.TRACK_LANDSCAPE;
        const tracking = MathUtils.lerp(weight[0], weight[1], MathUtils.smoothstep(camera.aspect, aspect[0], aspect[1]));
        const sheetX = MathUtils.lerp(paper.REST_X, paperEdgeX, paperDrag(contact.progress));
        aim.set(x + sheetX, y + paper.TRACK_HEIGHT, z + paper.REST_Z).applyMatrix4(matrix);
        focus.lerp(aim, tracking * follow);
      }
      camera.position.lerp(end, t);
      camera.position.x -= scale * .145 * bend;
      camera.position.y += scale * .074 * bend;
      camera.position.z += scale * .09 * bend;
      const clearance = paper.TRACK_CLEARANCE;
      const extra = clearance.distance * (1 - MathUtils.smoothstep(camera.aspect, ...clearance.aspect));
      if (extra > 0) camera.position.lerp(focus, -extra * follow);
      camera.lookAt(focus);
      if (framing.roll) camera.rotateZ(MathUtils.degToRad(framing.roll) * t);
    },
  };
}
