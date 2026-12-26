"use client";

import { useFrame, useLoader } from "@react-three/fiber";
import { lazy, Suspense, useEffect, useMemo, useRef } from "react";
import { MathUtils, Matrix4, type Mesh, type Group, type Object3D } from "three";
import type { Journey } from "@/context/SceneJourneyContext";
import { isCaseStudyActive } from "@/lib/caseStudyStage";
import { CONFIG } from "@/config/constants";
import { contactSheet } from "@/data/content";
import { WorkstationTextureLoader } from "../Workstation/WorkstationTextureLoader";
import { isDrift } from "@/lib/scrollLoop";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { driftInkMask, driftPhase, setDriftFront } from "./drift";
import { LetterHand } from "./LetterHand";
import { createLetterPose, createReadingGrip, paperLift, sheetWidth, sheetHeight, paperWidth as width, paperHeight as height } from "./letterPose";
import { createPaperSurface } from "./paper";
import { createActionMotion } from "./actions";
import { pressVinyl, paperTexture, printLabel } from "./print";

const flat = -Math.PI / 2;
const ContactPhone = lazy(() => import("./ContactPhone"));

function pixelPlane(w: number, h: number, px: number, py: number) {
  return new Matrix4().set(
    w / px, 0, 0, -w/2,
    0, -h / py, 0, h/2,
    0, 0, 1, 0,
    0, 0, 0, 1,
  );
}

const paperPlane = pixelPlane(width, height, sheetWidth, sheetHeight);
const vinylPlane = pixelPlane(.298, .298, 400, 400);

export function Sleeve({ contact, model }: { contact: NonNullable<Journey["contact"]>; model: Object3D }) {
  const { loopProgressRef, loopVariant } = useHeroTransition();
  const pose = useMemo(() => createLetterPose(), []);
  const grip = useMemo(() => createReadingGrip(), []);
  const letter = useRef<Group>(null);
  const hand = useRef<Group>(null);
  const handProgress = useRef(0);
  const putDown = useRef(0);
  const page = useRef<Mesh>(null);
  const shadow = useRef<Mesh>(null);
  const disc = useRef<Mesh>(null);
  const label = useRef<Mesh>(null);
  const { workstation: w } = useDebugSettings();
  const { x, y, z } = w.turntablePosition;
  const arm = useMemo(() => model.getObjectByName("Tonearm_Pivot"), [model]);
  const ink = useLoader(WorkstationTextureLoader, contactSheet.pages[0]);
  const [stock, vinyl, print] = useMemo(() => [paperTexture(), pressVinyl(), printLabel()], []);
  const surface = useMemo(() => createPaperSurface(stock, ink), [stock, ink]);
  const lastFlat = useRef(-1);
  const actions = useMemo(() => createActionMotion(), []);
  const lastPresence = useRef(0);
  const projection = useMemo(() => new Matrix4(), []);
  const previous = useMemo(() => new Matrix4(), []);
  const previousRoom = useMemo(() => new Matrix4(), []);
  const last = useRef(-1);
  const departure = useRef(0);
  const previousFrame = useRef(contact.getFraming());
  const screen = useMemo(() => new Matrix4(), []);
  const { player } = contact;
  useEffect(() => () => {
    stock.dispose();
    vinyl.dispose();
    print.dispose();
  }, [stock, vinyl, print]);
  useEffect(() => () => { arm?.rotation.set(0,0,0); }, [arm]);
  useEffect(() => () => surface.dispose(), [surface]);

  useFrame(({camera: mainCamera, size}, dt) => {
    const view = contact.exitView;
    const camera = view?.camera ?? mainCamera;
    const exit = loopProgressRef.current;
    const drift = !contact.reduced && view && isDrift(loopVariant) ? loopVariant : null;
    const phase = drift ? driftPhase(exit) : 0;
    const lower = contact.reduced || drift ? 0 : MathUtils.smootherstep(exit, 0, CONFIG.scrollLoop.LETTER_EXIT);
    const links = contact.links.current;
    const button = player.button;
    if (!links || !button || !page.current || !letter.current || !hand.current || !shadow.current || !disc.current || !label.current) return;
    const t = Math.min(contact.progress, MathUtils.lerp(1, CONFIG.workstation.PAPER.REACH_START, putDown.current));
    letter.current.visible = lower < 1;
    const hidden = lower >= 1 || t < .17 || isCaseStudyActive();
    const { presence, offset } = actions(contact.progress, exit, dt, contact.reduced);
    if (presence !== lastPresence.current) {
      links.style.setProperty("--presence", String(presence));
      lastPresence.current = presence;
    }
    if (presence && !contact.reduced) links.style.setProperty("--float", offset.toFixed(2) + "px");
    const disabled = exit > 0 || presence < 1 || hidden || putDown.current > 0;
    const changed = links.hidden !== hidden || button.hidden !== disabled;
    if (changed) {
      links.toggleAttribute("hidden", hidden);
      button.toggleAttribute("hidden", disabled);
    }
    if (links.inert !== disabled) links.toggleAttribute("inert", disabled);
    if (exit > 0 || t < .72 || hidden) player.stop();
    player.advance(Math.min(dt,.1), contact.reduced);
    label.current.rotation.z = player.rotation;
    arm?.rotation.set(player.pitch, player.yaw, 0, "YXZ");
    if (t === 0 && last.current === 0) return;
    const lift = paperLift(t);
    handProgress.current = t;
    const index = Number(contact.alternatePrint.current?.dataset.cvPage ?? 0);
    grip(hand.current.position, size.width / size.height, lift, index, dt, contact.reduced);
    surface.setPrint(contact.alternatePrint.current);
    const flat = surface.update(lift, dt, contact.reduced || exit > 0, size.width / size.height, t);
    if (lastFlat.current !== flat) {
      links.style.setProperty("--flat", String(flat));
      lastFlat.current = flat;
    }
    const x = size.width/2, y = size.height/2;
    projection.set(x,0,0,x, 0,-y,0,y, 0,0,1,0, 0,0,0,1)
      .multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    const room = letter.current.parent!;
    room.updateWorldMatrix(true, false);
    const framing = contact.getFraming();
    if (!changed && departure.current === exit && previousFrame.current === framing &&
      last.current === t && previous.equals(projection) && previousRoom.equals(room.matrixWorld)) return;
    departure.current = exit;
    previousFrame.current = framing;
    last.current = t;
    pose(letter.current, hand.current, shadow.current, camera, size.width, size.height, t, lift, framing, lower, phase);
    if (hidden) return;
    previous.copy(projection);
    previousRoom.copy(room.matrixWorld);
    const align = (node: HTMLElement, mesh: Mesh, plane: Matrix4) => {
      mesh.updateWorldMatrix(true,false);
      screen.multiplyMatrices(projection,mesh.matrixWorld).multiply(plane);
      const e = screen.elements;
      const property = mesh === page.current ? "--projection" : "transform";
      if (mesh === page.current && t >= .99 && lower === 0) {
        const d = e[15];
        node.style.setProperty(property, "matrix(" + [e[0]/d, e[1]/d, e[4]/d, e[5]/d, e[12]/d, e[13]/d].join(",") + ")");
      } else {
        node.style.setProperty(property, "matrix3d(" + e.join(",") + ")");
      }
    };
    links.style.setProperty("opacity", String(MathUtils.smoothstep(t, .17, .265) * (contact.reduced ? 1 - exit : 1)));
    if (drift && view) {
      let discX = 0, discY = 0;
      if (drift === "drift-vinyl") {
        disc.current.updateWorldMatrix(true, false);
        screen.multiplyMatrices(projection, disc.current.matrixWorld);
        const e = screen.elements;
        const unit = e[15] * size.height;
        discX = e[12] / unit;
        discY = e[13] / unit;
      }
      setDriftFront(view.driftFront, drift, phase, size.width / size.height, discX, discY);
    } else {
      align(button,disc.current,vinylPlane);
    }
    align(links,page.current,paperPlane);
    if (t >= CONFIG.workstation.CONTACT_ACTIONS_ENTER && exit < CONFIG.workstation.CONTACT_ACTIONS_EXIT) {
      const e = screen.elements;
      links.style.setProperty("--inverse-scale", String(e[15] / Math.hypot(e[0], e[1])));
    }
    links.style.setProperty("--ink-mask", drift && view ? driftInkMask(view.driftFront, screen, size.height) : "");
  }, .6);

  return <>
    {contact.messages && <Suspense fallback={null}><ContactPhone contact={contact} putDown={putDown} /></Suspense>}
    <mesh ref={shadow} {...surface.shadow} raycast={() => null} />
    <group ref={letter}>
      <mesh ref={page} name="ContactSheet" {...surface.mesh} />
      <group ref={hand} visible={false}>
        <Suspense fallback={null}><LetterHand progress={handProgress} projectHand={surface.projectHand} /></Suspense>
      </group>
    </group>
    <group position={[x,y,z]} scale={w.turntableScale} rotation-y={w.turntableRotation.y*Math.PI/180}>
      <mesh ref={disc} position={[-.015,.064,-.009]} rotation-x={flat}>
        <circleGeometry args={[.149,80]} />
        <meshBasicMaterial map={vinyl} toneMapped={false} />
        <mesh ref={label} position-z={.0004}>
          <circleGeometry args={[.049,56]} />
          <meshBasicMaterial map={print} toneMapped={false} />
        </mesh>
      </mesh>
    </group>
  </>;
}
