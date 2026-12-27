import {
  BoxGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Shape, ShapeGeometry, Vector2, type Material, type Object3D, type Texture,
} from "three";
import { createNitroSurface } from "@/components/Skate/NitroStrip";
import { PARK_BUILDER } from "@/config/parkBuilder";
import type { Item } from "@/lib/skate/blueprint";

const { colors } = PARK_BUILDER;

export function disposeModel(object: Object3D, maps = false) {
  const materials = new Set<Material>();
  object.traverse(node => {
    if (!("geometry" in node && "material" in node)) return;
    const mesh = node as Mesh;
    mesh.geometry.dispose();
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material);
  });
  for (const material of materials) {
    if (maps && material instanceof MeshStandardMaterial) material.map?.dispose();
    material.dispose();
  }
}

export function box(group: Group, material: Material, w: number, h: number, d: number, x: number, y: number, z: number) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

export function pieceShape({ type, width: w, depth: d, height: h }: Item, paint: Texture) {
  const root = new Group();
  const body = new MeshStandardMaterial({ color: colors.body, roughness: .88 });
  const metal = new MeshStandardMaterial({ color: colors.steel, roughness: .6 });
  const bar = (radius: number, length: number, y: number, z: number) => {
    const tube = new Mesh(new CylinderGeometry(radius, radius, length, 16), metal);
    tube.position.set(0, y, z);
    tube.rotation.z = Math.PI / 2;
    root.add(tube);
  };

  if (type === "nitro") {
    const pad = createNitroSurface(paint, 1);
    pad.scale.set(w / pad.geometry.parameters.width, d / pad.geometry.parameters.height, 1);
    pad.position.set(0, .018, 0);
    root.add(pad);
  } else if (type === "arrow") {
    const outline = new Shape();
    const neck = d / 2 - Math.min(w * .86, d * .48);
    outline.moveTo(0, d / 2);
    for (const [x, y] of [[-.5, neck], [-.15, neck], [-.15, -d / 2], [.15, -d / 2], [.15, neck], [.5, neck]]) {
      outline.lineTo(w * x, y);
    }
    const arrow = new Mesh(new ShapeGeometry(outline), new MeshBasicMaterial({
      color: colors.accent, transparent: true, opacity: .94, depthTest: false, depthWrite: false,
    }));
    arrow.rotation.x = -Math.PI / 2;
    arrow.position.y = .035;
    arrow.renderOrder = 10;
    root.add(arrow);
  } else if (type === "rail") {
    const radius = Math.min(d / 2, h / 3);
    bar(radius, w, h - radius, 0);
    const count = Math.max(2, Math.ceil(w / 2));
    for (let i = 0; i < count; i++) {
      const post = new Mesh(new CylinderGeometry(radius * .78, radius * .78, h - radius, 10), metal);
      post.position.set((i / (count - 1) - .5) * w * .84, (h - radius) / 2, 0);
      root.add(post);
    }
  } else if (type === "floor" || type === "platform") {
    const rim = type === "floor" ? 0 : Math.min(.09, h * .33);
    box(root, body, w, h - rim, d, 0, -(h - rim) / 2, 0);
    if (rim) box(root, metal, w, rim, d, 0, -h + rim / 2, 0);
  } else if (type === "box") {
    const rim = Math.min(h * .2, .07);
    box(root, body, w, h - rim, d, 0, (h - rim) / 2, 0);
    box(root, metal, w + .01, rim, d + .01, 0, h - rim / 2, 0);
  } else if (type === "bowl") {
    const contour = [new Vector2(0, 0)];
    for (let i = 0; i <= 32; i++) {
      const angle = Math.PI / 2 * i / 32;
      contour.push(new Vector2(.27 + .61 * Math.sin(angle), h * (1 - Math.cos(angle))));
    }
    contour.push(new Vector2(1, h), new Vector2(1, 0));
    body.side = DoubleSide;
    const bowl = new Mesh(new LatheGeometry(contour.reverse(), 64), body);
    bowl.scale.set(w / 2, 1, d / 2);
    root.add(bowl);
    const rim = new Mesh(new LatheGeometry([new Vector2(.87, h), new Vector2(.89, h + .025), new Vector2(.91, h)], 64), metal);
    metal.side = DoubleSide;
    rim.scale.copy(bowl.scale);
    root.add(rim);
  } else if (type !== "note") {
    const shape = new Shape();
    const a = d / 2;
    shape.moveTo(-a, 0);
    if (type === "stairs") {
      const count = Math.min(24, Math.max(2, Math.round(h / .2)));
      for (let i = 1; i <= count; i++) {
        const y = h * i / count;
        shape.lineTo(-a + d * (i - 1) / count, y);
        shape.lineTo(-a + d * i / count, y);
      }
    } else if (type === "bank") {
      shape.lineTo(a * .78, h);
    } else {
      const reach = type === "mini" ? d * .31 : d * .86;
      const lip = type === "mini" ? d * .43 : d * .36;
      const quarter = (side: number) => {
        for (let i = 0; i <= 24; i++) {
          const t = Math.PI / 2 * (side > 0 ? i / 24 : 1 - i / 24);
          shape.lineTo(side * (lip - reach * (1 - Math.sin(t))), h * (1 - Math.cos(t)));
        }
        bar(Math.min(.04, h * .11), w, h, -side * lip);
      };
      if (type === "mini") {
        shape.lineTo(-a, h);
        quarter(-1);
      }
      quarter(1);
    }
    shape.lineTo(a, h);
    shape.lineTo(a, 0);
    const geo = new ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
    geo.translate(0, 0, -w / 2).rotateY(Math.PI / 2);
    root.add(new Mesh(geo, [new MeshStandardMaterial({ color: colors.side }), body]));
  }
  root.traverse(node => {
    if (node instanceof Mesh && type !== "arrow" && type !== "nitro") node.castShadow = node.receiveShadow = true;
  });
  return root;
}
