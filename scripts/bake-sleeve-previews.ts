import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { catalogue } from "@/components/Collection/catalogue";

async function proofs() {
  const covers: Record<string, string> = {};
  for (const album of catalogue) {
    const file = join("public", album.file);
    const bytes = await sharp(file).resize(64, 64, { fit: "fill" }).webp({ quality: 54 }).toBuffer();
    covers[album.id] = "data:image/webp;base64," + bytes.toString("base64");
  }
  await writeFile("src/components/Collection/sleevePreviews.json", JSON.stringify(covers,null,2) + "\n");
}

void proofs();
