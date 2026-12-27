import { CanvasTexture, MathUtils, SRGBColorSpace } from "three";
import { KLODZKO } from "@/config/skateKlodzko";
import { contains } from "@/lib/skate/course";
import { gallery, H, megaLip } from "@/lib/skate/klodzkoPlan";

const { gallery: deck, transfers: { resolution, reveal } } = KLODZKO;

export function galleryReveal({ x, y, z }: { x: number; y: number; z: number }) {
  if (y < gallery.bottom && contains(gallery, x, z)) return 0;
  return MathUtils.smootherstep(y, gallery.bottom - H(reveal), gallery.bottom);
}

function joints(ctx: CanvasRenderingContext2D) {
  const { mega, origin, unit } = KLODZKO;
  const back = (megaLip - origin.z) / unit, toe = back + deck.run;
  const width = mega.left - deck.left;
  ctx.fillStyle = "#bfc0c1";
  for (let i = 1; i < 4; i++) {
    ctx.fillRect(deck.left + i * width / 4, back, KLODZKO.joint, deck.front - back);
  }
  for (const z of [toe, (deck.front + toe) / 2]) ctx.fillRect(deck.left, z, width, KLODZKO.joint);
  const shade = ctx.createLinearGradient(0, back, 0, toe + 1);
  shade.addColorStop(0, "rgba(35,38,53,0)");
  shade.addColorStop(.64, "rgba(35,38,53,.13)");
  shade.addColorStop(1, "rgba(35,38,53,0)");
  ctx.fillStyle = shade;
  ctx.fillRect(deck.left, back, width, toe + 1 - back);
}

export function galleryMap() {
  const canvas = document.createElement("canvas");
  canvas.width = resolution;
  canvas.height = Math.round(canvas.width * gallery.halfZ / gallery.halfX);
  const ctx = canvas.getContext("2d", { alpha: false })!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(canvas.width * H(1) / (2 * gallery.halfX), canvas.height * H(1) / (2 * gallery.halfZ));
  ctx.translate(-deck.left, (KLODZKO.origin.z - gallery.back) / H(1));
  joints(ctx);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
