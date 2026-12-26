import assert from "node:assert/strict";
import { Group, PerspectiveCamera, Vector3 } from "three";
import { CONFIG } from "@/config/constants";
import { calculateDetailsLayout } from "@/lib/detailsLayout";
import { calculateHeroSafeZone } from "@/lib/heroSafeZone";
import { mobileComposition } from "@/lib/mobileComposition";
import { positionReadingSpiral, spiralPhase } from "@/lib/readingSpiral";
import { checkDetailsLayout, detailsLayoutViewports } from "./details-layout-contract";

console.log(checkDetailsLayout());

const point = new Vector3();
const sheet = new Group();
for (const [width, height] of [...detailsLayoutViewports, [2560, 1080]]) {
  const size = { viewportWidth: width, viewportHeight: height };
  const layout = calculateDetailsLayout(size);
  const mobile = mobileComposition(width, height);
  const margin = mobile.compact ? mobile.edge : calculateHeroSafeZone(size).marginX - layout.sideOutset;
  const camera = new PerspectiveCamera(CONFIG.scene.CAMERA_FOV, width / height);
  camera.position.z = CONFIG.scene.CAMERA_REST_Z;
  camera.updateMatrixWorld();
  const h = 2 * camera.position.z * Math.tan(camera.fov * Math.PI / 360);
  const w = h * camera.aspect;
  const start = layout.sections.projects.headingY;
  const end = layout.projectStage ? start + layout.projectStage.travel : layout.sections.projects.bottomY;
  for (const scroll of [0, start, (start + end) / 2, end, layout.sections.bio.headingY, layout.overflow]) {
    assert.equal(spiralPhase(1, scroll, layout, height), 0, "Reading positions are level");
  }
  const swing = { left: 0, right: 0, back: 0 };
  let previousX = 0;
  let previousZ = 0;
  for (let i = 0; i <= 360; i++) {
    const scroll = start * i / 360;
    const phase = spiralPhase(1, scroll, layout, height);
    positionReadingSpiral(sheet, phase, w, h);
    sheet.updateMatrixWorld();
    swing.left = Math.min(swing.left, sheet.position.x);
    swing.right = Math.max(swing.right, sheet.position.x);
    swing.back = Math.min(swing.back, sheet.position.z);
    assert.ok(Math.abs(sheet.position.x - previousX) < w * .01);
    assert.ok(Math.abs(sheet.position.z - previousZ) < camera.position.z * .01);
    previousX = sheet.position.x;
    previousZ = sheet.position.z;
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      point.set(x * (.5 - margin / width) * w, y * h / 2, CONFIG.scene.DETAILS_GROUP_Z);
      point.applyMatrix4(sheet.matrixWorld).project(camera);
      assert.ok(Math.abs(point.x) < 1, `Spiral clips the sheet at ${width}×${height}`);
    }
  }
  assert.ok(swing.left < -.04 * w && swing.right > .04 * w && swing.back < -.1 * camera.position.z);
}

console.log("PASS: the spiral clears both edges and returns to a level plane at the projects and Bio.");
