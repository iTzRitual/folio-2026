import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function GET(_request: Request, { params }: { params: Promise<{ asset: string }> }) {
  const { asset } = await params;
  if (process.env.NODE_ENV !== "development" || (asset !== "paper.glb" && asset !== "phone.glb")) {
    return new Response(null, { status: 404 });
  }
  const file = await readFile(join(process.cwd(), "raw/hands-e", asset)).catch(() => null);
  if (!file) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(file), {
    headers: { "Content-Type": "model/gltf-binary", "Cache-Control": "private, no-store" },
  });
}
