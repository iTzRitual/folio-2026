import {
  Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, Scene, ShaderMaterial,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { bowlLanternModel } from "@/components/Skate/BowlLanternModel";
import { concreteMap } from "@/components/Skate/Concrete";
import { galleryMap } from "@/components/Skate/GalleryPark";
import { klodzkoGeometry } from "@/components/Skate/KlodzkoGeometry";
import { createGalleryArrows, createNitroSurface, loadNitroMap } from "@/components/Skate/NitroStrip";
import { createSkylightGlass } from "@/components/Skate/SkylightGlass";
import { streetlightModel } from "@/components/Skate/StreetlightModel";
import { PARK_BUILDER } from "@/config/parkBuilder";
import { CONFIG } from "@/config/constants";
import { KLODZKO } from "@/config/skateKlodzko";
import { SKATE_PIPE } from "@/config/skatePipe";
import { SKATE_PARK } from "@/config/skatePark";
import { bowlOrigin } from "@/lib/skate/bowlLanterns";
import { bowlBase, gallery, streetlights, X, Z } from "@/lib/skate/klodzkoPlan";
import { contains } from "@/lib/skate/course";
import { createPark, type Park } from "@/lib/skate/park";
import { box } from "./pieces";

const { colors } = PARK_BUILDER;
const { unit, origin, alcove, bounds, seam } = KLODZKO;
const { desk } = SKATE_PARK;

function groundGrid() {
  const mesh = new Mesh(new PlaneGeometry(400, 400), new ShaderMaterial({
    uniforms: {
      base: { value: new Color(colors.ground) }, fine: { value: new Color(colors.grid) }, bold: { value: new Color(colors.major) },
    },
    vertexShader: `
      varying vec2 plane;
      void main() {
        vec4 p = modelMatrix * vec4(position, 1.);
        plane = abs(modelMatrix[2].z) > .5 ? p.xy : p.xz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }
    `,
    fragmentShader: `
      varying vec2 plane;
      uniform vec3 base, fine, bold;
      float grid(vec2 p) {
        vec2 d = abs(fract(p - .5) - .5) / fwidth(p);
        return (1. - smoothstep(.08, .9, min(d.x, d.y))) * (1. - smoothstep(.15, .55, length(fwidth(p))));
      }
      void main() {
        vec3 c = mix(base, fine, .48 * grid(plane));
        c = mix(c, bold, .48 * grid(plane * .2));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }
    `,
  }));
  return mesh;
}

function workstation(park: Park) {
  const group = new Group();
  const surface = new MeshStandardMaterial({ color: "#575a5c" });
  const graphite = new MeshStandardMaterial({ color: "#393c41" });
  const plastic = new MeshStandardMaterial({ color: "#737677" });
  const black = new MeshStandardMaterial({ color: "#20242a" });
  const glass = new MeshStandardMaterial({ color: "#172023", roughness: .36 });
  const ivory = new MeshStandardMaterial({ color: "#bbbcb2" });
  const leaves = new MeshStandardMaterial({ color: "#536c58" });
  const cover = new MeshStandardMaterial({ color: "#869fa2", transparent: true, opacity: .31, depthWrite: false });
  box(group, surface, desk.right - desk.left, desk.thickness, seam - desk.back,
    (desk.left + desk.right) / 2, -desk.thickness / 2, (seam + desk.back) / 2);
  for (const solid of park.solids) {
    const { name, halfX: x, halfZ: z, bottom, top, surface: face } = solid;
    if (name === "WallSkateboard" || name === "DustCover") continue;
    if (name === "CRTMonitor" && !face) continue;
    const h = top - bottom;
    const part = new Group();
    part.position.set(solid.x, bottom, solid.z);
    part.rotation.y = Math.atan2(solid.sin, solid.cos);
    group.add(part);
    if (name === "MusicCabinet") {
      box(part, surface, 2 * x, desk.thickness, 2 * z, 0, h - desk.thickness / 2, 0);
      continue;
    }
    if (face === "vinyl") {
      const disc = new Mesh(new CylinderGeometry(x, x, h, 56), black);
      disc.position.y = h / 2;
      part.add(disc);
      const label = CONFIG.workstation.VINYL.LABEL_RADIUS * CONFIG.workstation.TURNTABLE_SCALE;
      const badge = new Mesh(new CylinderGeometry(label, label, .0005, 28), ivory);
      badge.position.y = h;
      part.add(badge);
      continue;
    }
    if (name === "SillPlant") {
      const pot = new Mesh(new CylinderGeometry(x, x * .76, h, 20), plastic);
      pot.position.y = h / 2;
      const plant = new Mesh(new CylinderGeometry(x * .74, x * .45, h, 9), leaves);
      plant.position.y = h * 1.5;
      part.add(pot, plant);
      continue;
    }
    if (name === "Turntable" && bottom === park.cabinet.height) {
      const lid = new Mesh(new RoundedBoxGeometry(x * 2, z * 2, .006, 2, .002), cover);
      lid.rotation.x = -.436;
      lid.position.set(0, h + z * Math.cos(lid.rotation.x), -z - z * Math.sin(lid.rotation.x));
      part.add(lid);
    }
    const material = face === "sill" ? ivory : name === "Tonearm" || name === "Turntable" ? plastic : graphite;
    const chassis = new Mesh(new RoundedBoxGeometry(2 * x, h, 2 * z, 2, Math.min(.012, h / 5, x, z)), material);
    chassis.position.y = h / 2;
    part.add(chassis);
    if (face === "roof") {
      box(part, black, .39, .313, .011, 0, h * .56, z);
      const screen = new Mesh(new RoundedBoxGeometry(.354, .269, .026, 3, .011), glass);
      screen.position.set(0, h * .56, z);
      part.add(screen);
      box(part, black, .306, bottom, .31, 0, -bottom / 2, 0);
      for (let i = 0; i < 5; i++) box(part, plastic, .018, .009, .008, -.055 + i * .027, .054, z);
      for (let i = 0; i < 11; i++) box(part, black, .011, .001, .116, -.15 + .03 * i, h, -.133);
      box(part, new MeshBasicMaterial({ color: colors.accent }), .01, .005, .006, .17, .054, z);
    } else if (name.endsWith("Speaker")) {
      for (const [radius, y] of [[.046, .078], [.023, .168]]) {
        const driver = new Mesh(new CylinderGeometry(radius, radius, .008, 24), black);
        driver.rotation.x = Math.PI / 2;
        driver.position.set(0, y, z);
        part.add(driver);
      }
    } else if (face === "keys") {
      for (let i = 0; i < 5; i++) box(part, plastic, x * 1.94, .003, z * .28, 0, h, (i - 2) * z * .37);
      for (let i = 1; i < 15; i++) box(part, graphite, .0022, .005, z * 1.81, (i / 15 * 2 - 1) * x, h, 0);
      box(part, plastic, x * .73, .004, z * .29, -.012, h + .002, z * .74);
    }
  }
  return group;
}

export function buildSite(refresh: () => void, separateBowl = false) {
  const scene = new Scene();
  const park = createPark(false);
  const model = new Group(), obstacles = new Group(), flat = new Group();
  model.scale.setScalar(1 / unit);
  model.position.set(-origin.x / unit, 0, -origin.z / unit);
  const grid = groundGrid();
  scene.add(grid, model);
  scene.background = new Color(colors.ground);
  const { base, stages, gallery: galleryModel, rooftop, alamosa } = klodzkoGeometry(park, separateBowl);
  const gridLevel = Math.min(base.boundingBox?.min.y ?? -desk.thickness, alamosa?.boundingBox?.min.y ?? 0) / unit - .08;
  const map = concreteMap(park);
  const pavement = new MeshStandardMaterial({ vertexColors: true, roughness: .95 });
  const concrete = new MeshStandardMaterial({ vertexColors: true, map, roughness: .95 });
  const slab = new Mesh(base, concrete);
  const upper = new Mesh(galleryModel, new MeshStandardMaterial({ vertexColors: true, roughness: .95, map: galleryMap() }));
  upper.add(new Mesh(rooftop, upper.material));
  obstacles.add(upper);
  const edge = (bounds.right - desk.right) / 2;
  const surface = new MeshStandardMaterial({ color: KLODZKO.concrete.flat });
  box(flat, surface, 2 * edge, desk.thickness, origin.z - alcove.back,
    desk.right + edge, -desk.thickness / 2, (origin.z + alcove.back) / 2);
  const [[west, back], , [east, front]] = bowlBase;
  const fill = new Mesh(new PlaneGeometry(east - west, front - back), surface);
  fill.rotation.x = -Math.PI / 2;
  fill.position.set((west + east) / 2, 0, (back + front) / 2);
  flat.add(fill);
  model.add(slab, flat, obstacles, workstation(park));
  for (const [i, geometry] of stages.entries()) obstacles.add(new Mesh(geometry, i < 4 ? concrete : pavement));
  const paint = loadNitroMap(refresh);
  const strip = createNitroSurface(paint);
  upper.add(createGalleryArrows(paint));
  obstacles.add(strip);
  const { body, lens } = streetlightModel();
  const stem = new MeshStandardMaterial({ color: KLODZKO.lighting.housing });
  const bulb = new MeshBasicMaterial({ color: KLODZKO.lighting.color });
  const lamps = bowlLanternModel();
  const bowlLights = new Group();
  bowlLights.position.copy(bowlOrigin);
  bowlLights.scale.setScalar(unit);
  bowlLights.add(new Mesh(lamps.body, stem), new Mesh(lamps.lens, bulb));
  const pivot = new Group();
  const basin = alamosa ? new Group() : obstacles;
  if (alamosa) {
    basin.add(new Mesh(alamosa, concrete));
    pivot.position.set(X(SKATE_PIPE.x), 0, Z(SKATE_PIPE.z));
    basin.position.copy(pivot.position).negate();
    pivot.add(basin);
    obstacles.add(pivot);
  }
  basin.add(bowlLights);
  for (const { x, z, bottom } of streetlights) {
    const pole = new Group();
    pole.position.set(x, bottom, z);
    pole.scale.setScalar(unit);
    pole.add(new Mesh(body, stem), new Mesh(lens, bulb));
    obstacles.add(pole);
  }
  model.traverse(node => {
    if (node instanceof Mesh && node !== strip) node.castShadow = node.receiveShadow = true;
  });
  basin.add(createSkylightGlass());
  const sunlight = new DirectionalLight("#fff5e3", 2.12);
  sunlight.position.set(-12, 42, -13);
  sunlight.target.position.set(17, 0, 0);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunlight.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: .5, far: 100 });
  sunlight.shadow.camera.updateProjectionMatrix();
  sunlight.shadow.normalBias = .018;
  sunlight.shadow.bias = -.00012;
  scene.add(sunlight, sunlight.target, new HemisphereLight("#f4f6ff", "#999da9", 1.89));
  return {
    scene, grid, model, sunlight, paint, upper, pivot,
    alignGrid(side: boolean) {
      grid.rotation.x = side ? 0 : -Math.PI / 2;
      grid.position.set(0, side ? 0 : gridLevel, side ? -75 : 0);
    },
    setBase(full: boolean) {
      flat.visible = !full;
      obstacles.visible = full;
      slab.material = full ? concrete : pavement;
    },
    level(x: number, z: number) {
      const px = X(x), pz = Z(z);
      if (flat.visible) return pz >= seam || px > desk.right ? 0 : park.deskHeight(px, pz, Infinity) / unit;
      return park.groundHeight(px, pz, contains(gallery, px, pz) ? gallery.bottom : Infinity) / unit;
    },
    upperLevel(x: number, z: number) {
      if (upper.visible && obstacles.visible && contains(gallery, X(x), Z(z))) return park.groundHeight(X(x), Z(z)) / unit;
    },
  };
}

export type Site = ReturnType<typeof buildSite>;
