import { Mesh, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from "three";
import { KLODZKO } from "@/config/skateKlodzko";
import { galleryStrips, nitroStrip } from "@/lib/skate/klodzkoPlan";

export function loadNitroMap(onLoad?: () => void) {
  const map = new TextureLoader().load(KLODZKO.mega.nitro.paint, onLoad);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

export function createNitroSurface(map: Texture, arrows: number = KLODZKO.mega.nitro.arrows) {
  return arrowsOn(map, arrows, nitroStrip, false);
}

export function createGalleryArrows(map: Texture) {
  const [sill, vinyl] = galleryStrips;
  return arrowsOn(map, galleryStrips.length, { ...sill, front: vinyl.front }, true);
}

function arrowsOn(map: Texture, arrows: number, { left, right, back, front, nitroHeight }: typeof nitroStrip, sideways: boolean) {
  const geometry = sideways ? new PlaneGeometry(front - back, right - left) : new PlaneGeometry(right - left, front - back);
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * arrows);
  const material = new MeshStandardMaterial({
    map, transparent: true, opacity: .8, roughness: 1, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
  const mesh = new Mesh(geometry, material);
  mesh.rotation.set(-Math.PI / 2, sideways ? Math.PI / 2 : 0, 0, "YXZ");
  if (sideways) mesh.renderOrder = 2;
  mesh.position.set((left + right) / 2, nitroHeight + .000025, (front + back) / 2);
  return mesh;
}
