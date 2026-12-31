import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { catalogue, shelfLayout } from "@/components/Collection/catalogue";

async function proofs() {
  const covers: Record<string, string> = {};
  const { columns, size, bleed, source } = shelfLayout;
  const stride = size + 2 * bleed;
  const width = stride * columns;
  const tiles = [];
  for (const [i, album] of catalogue.entries()) {
    const file = join("public", album.file);
    const bytes = await sharp(file).resize(64, 64, { fit: "fill" }).webp({ quality: 54 }).toBuffer();
    const input = await sharp(file).resize(size, size, { fit: "fill" })
      .extend({ top: bleed, right: bleed, bottom: bleed, left: bleed, extendWith: "copy" })
      .png().toBuffer();
    tiles.push({ input, left: i % columns * stride, top: Math.floor(i / columns) * stride });
    covers[album.id] = "data:image/webp;base64," + bytes.toString("base64");
  }
  await sharp({ create: { width, height: width, channels: 3, background: "#111111" } })
    .composite(tiles).webp({ quality: 85, smartSubsample: true }).toFile(join("public", source));
  await writeFile("src/components/Collection/sleevePreviews.json", JSON.stringify(covers,null,2) + "\n");
}

void proofs();
