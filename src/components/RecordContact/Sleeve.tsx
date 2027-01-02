"use client";

import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { MathUtils, Matrix4, TextureLoader, Mesh, type Group, type Object3D } from "three";
import { ScenePreparationContext } from "@/context/ScenePreparationContext";
import type { Journey } from "@/context/SceneJourneyContext";
import { isCaseStudyActive } from "@/lib/caseStudyStage";
import { CONFIG } from "@/config/constants";
import { contactSheet } from "@/data/content";
import { WorkstationTextureLoader } from "../Workstation/WorkstationTextureLoader";
import { isDrift } from "@/lib/scrollLoop";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { driftInkMask, driftPhase, setDriftFront } from "./drift";
import ContactPhone from "./ContactPhone";
import { LetterHand } from "./LetterHand";
import { createLetterPose, createReadingGrip, paperLift, paperProgress, sheetWidth, sheetHeight, paperWidth as width, paperHeight as height } from "./letterPose";
import { createPaperSurface } from "./paper";
import { PageMotionContext } from "./pageMotion";
import { createWristFlick } from "./wristFlick";
import { createActionMotion } from "./actions";
import { paperTexture } from "./print";
import { useSelection, useSleeveTexture } from "./useSelection";
import { kineticEdition } from "../Collection/catalogue";
import { mountShelf } from "../Collection/physicalShelf";
import { createVinyl } from "./vinyl";
import { mountSlipmat } from "./slipmat";

const record = CONFIG.workstation.VINYL;
const flat = -Math.PI / 2;
const sleeveMaps = [contactSheet.pages[0], record.LABEL, record.SLIPMAT];

export function preloadSleeve(withPhone: boolean) {
  useLoader.preload(WorkstationTextureLoader, sleeveMaps);
  useLoader.preload(TextureLoader, record.GROOVES);
  useGLTF.preload(CONFIG.workstation.PAPER.HAND_URL);
  if (withPhone) useGLTF.preload(CONFIG.mobile.PHONE.MODEL_URL);
}

function pixelPlane(w: number, h: number, px: number, py: number) {
  return new Matrix4().set(
    w / px, 0, 0, -w/2,
    0, -h / py, 0, h/2,
    0, 0, 1, 0,
    0, 0, 0, 1,
  );
}

const paperPlane = pixelPlane(width, height, sheetWidth, sheetHeight);
const vinylPlane = pixelPlane(record.RADIUS * 2, record.RADIUS * 2, 400, 400);

export function Sleeve({ contact, model }: { contact: NonNullable<Journey["contact"]>; model: Object3D }) {
  const { loopProgressRef, loopVariant, revealProgressRef } = useHeroTransition();
  const pose = useMemo(() => createLetterPose(), []);
  const grip = useMemo(() => createReadingGrip(), []);
  const letter = useRef<Group>(null);
  const hand = useRef<Group>(null);
  const handProgress = useRef(0);
  const putDown = useRef(0);
  const book = useRef<Group>(null);
  const shadow = useRef<Mesh>(null);
  const disc = useRef<Group>(null);
  const platter = useRef<Mesh>(null);
  const { workstation: w } = useDebugSettings();
  const { x, y, z } = w.turntablePosition;
  const arm = useMemo(() => model.getObjectByName("Tonearm_Pivot"), [model]);
  const felt = useMemo(() => model.getObjectByName("Platter_FeltMat"), [model]);
  const [ink, original, printMat] = useLoader(WorkstationTextureLoader, sleeveMaps);
  useLayoutEffect(() => {
    if (felt instanceof Mesh) return mountSlipmat(felt, model.getObjectByName("Print_MatBrand"), printMat);
  }, [felt, model, printMat]);
  const label = useSleeveTexture(original, "label");
  const grooves = useLoader(TextureLoader, record.GROOVES);
  const print = useSelection()?.print;
  const vinyl = useMemo(() => createVinyl(label, grooves, print), [label, grooves, print]);
  const stock = useMemo(() => paperTexture(), []);
  const makeMotion = useContext(PageMotionContext) ?? createWristFlick;
  const surface = useMemo(() => createPaperSurface(stock, ink), [stock, ink]);
  const motion = useMemo(() => makeMotion(stock, ink), [makeMotion, stock, ink]);
  useEffect(() => () => motion.dispose(), [motion]);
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
  useLayoutEffect(() => {
    if (platter.current) platter.current.visible = player.loaded;
  }, [player]);
  const gl = useThree(state => state.gl);
  const preparation = useContext(ScenePreparationContext);
  useLayoutEffect(() => {
    const cabinet = letter.current?.parent?.children[0];
    if (!cabinet || !kineticEdition()) return;
    preparation?.pending.add(cabinet);
    const release = mountShelf(cabinet, player, sheet => {
      try {
        if (sheet) gl.initTexture(sheet);
      } catch (error) {
        preparation?.fail(error);
      } finally {
        preparation?.pending.delete(cabinet);
      }
    });
    return () => {
      preparation?.pending.delete(cabinet);
      release();
    };
  }, [gl, player, preparation]);
  useEffect(() => () => stock.dispose(), [stock]);
  useEffect(() => () => {
    vinyl.geometry.dispose();
    vinyl.ink?.dispose();
    vinyl.material.dispose();
  }, [vinyl]);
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
    if (!links || !button || !book.current || !letter.current || !hand.current || !shadow.current || !disc.current || !platter.current) return;
    const t = paperProgress(contact.progress, putDown.current);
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
    if (arm && (view || revealProgressRef.current >= CONFIG.workstation.BROWSER_REVEAL_START)) {
      player.advance(dt, contact.reduced);
      arm.rotation.set(player.pitch, player.yaw, 0, "YXZ");
      vinyl.pose(platter.current, arm, player.rotation, felt);
    }
    if (t === 0 && last.current === 0) return;
    const lift = paperLift(t);
    handProgress.current = t;
    const index = Number(contact.alternatePrint.current?.dataset.cvPage ?? 0);
    grip(hand.current.position, size.width / size.height, lift, index, dt, contact.reduced);
    const flat = surface.update(lift, dt, contact.reduced || exit > 0, size.width / size.height, t);
    const ready = !disabled && !contact.reduced && flat === 1;
    const active = motion.advance(book.current, surface, contact.alternatePrint.current, dt, ready, size.height);
    if (active) handProgress.current = Math.min(t, motion.grip);
    else surface.setPrint(contact.alternatePrint.current);
    if (links.hasAttribute("data-turning") !== active) links.toggleAttribute("data-turning", active);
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
    const align = (node: HTMLElement, mesh: Object3D, plane: Matrix4) => {
      mesh.updateWorldMatrix(true,false);
      screen.multiplyMatrices(projection,mesh.matrixWorld).multiply(plane);
      const e = screen.elements;
      const property = mesh === letter.current ? "--projection" : "transform";
      if (mesh === letter.current && t >= .99 && lower === 0) {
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
    align(links,letter.current,paperPlane);
    if (t >= CONFIG.workstation.CONTACT_ACTIONS_ENTER && exit < CONFIG.workstation.CONTACT_ACTIONS_EXIT) {
      const e = screen.elements;
      links.style.setProperty("--inverse-scale", String(e[15] / Math.hypot(e[0], e[1])));
    }
    const mask = view?.imprint
      ? view.imprint.project(view.driftFront, screen, size, exit, index)
      : drift && view ? driftInkMask(view.driftFront, screen, size.height) : "";
    links.style.setProperty("--ink-mask", mask);
  }, .6);

  return <>
    {contact.messages && <ContactPhone contact={contact} putDown={putDown} />}
    <mesh ref={shadow} {...surface.shadow} raycast={() => null} />
    <group ref={letter}>
      <group ref={book}>
        <mesh name="ContactSheet" {...surface.mesh} />
        {motion.leaf && <primitive object={motion.leaf} />}
        <group ref={hand} visible={false}>
          <LetterHand progress={handProgress} projectHand={surface.projectHand} />
        </group>
      </group>
    </group>
    <group position={[x, y, z]} scale={w.turntableScale} rotation-y={MathUtils.degToRad(w.turntableRotation.y)}>
      <group ref={disc} position={[record.CENTER.x, record.CENTER.y, record.CENTER.z]} rotation-x={flat}>
        <mesh ref={platter} name="VinylRecord" geometry={vinyl.geometry} material={vinyl.material} raycast={() => null} />
      </group>
    </group>
  </>;
}
