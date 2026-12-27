import { Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, TextureLoader, type Texture } from "three";
import { KLODZKO } from "@/config/skateKlodzko";
import { nitroStrip } from "@/lib/skate/klodzkoPlan";

export function loadNitroMap(onLoad?: () => void) {
  const map = new TextureLoader().load(KLODZKO.mega.nitro.paint, onLoad);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function createNitroSurface(map: Texture) {
  const { left, right, back, front, nitroHeight } = nitroStrip;
  const geometry = new PlaneGeometry(right - left, front - back);
  const material = new MeshStandardMaterial({
    map, transparent: true, opacity: .8, roughness: 1, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
  const mesh = new Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set((left + right) / 2, nitroHeight + .000025, (front + back) / 2);
  return mesh;
}
