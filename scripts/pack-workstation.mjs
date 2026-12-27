import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { MeshoptEncoder } from "meshoptimizer/encoder";
import { MeshoptDecoder } from "meshoptimizer/decoder";

const models = [
  "controller", "crt-monitor", "edifier-r1280dbs", "g-pro-wireless", "keyboard",
  "music-cabinet", "qck-hard", "skateboard-deck", "turntable",
];
const extension = "EXT_meshopt_compression";
const aligned = size => Math.ceil(size / 4) * 4;

function encode(bytes, view, accessors) {
  if (bytes.length < 256 || accessors.length !== 1 || view.extensions) return;
  const [accessor] = accessors;
  const { count } = accessor;
  const stride = bytes.length / count;
  const indices = view.target === 34963;
  if (accessor.sparse || accessor.byteOffset || view.byteStride || !Number.isInteger(stride)) return;
  if (indices ? stride !== 2 && stride !== 4 : stride % 4 || stride > 256) return;
  const mode = indices ? "INDICES" : "ATTRIBUTES";
  const packed = MeshoptEncoder.encodeGltfBuffer(bytes, count, stride, mode);
  if (packed.length + 180 >= bytes.length) return;
  const decoded = Buffer.alloc(bytes.length);
  MeshoptDecoder.decodeGltfBuffer(decoded, count, stride, packed, mode);
  assert(decoded.equals(bytes), "Mesh compression must preserve every attribute and index");
  return { packed, mode, count, stride };
}

function pack(source) {
  const end = source.readUInt32LE(12) + 20;
  const doc = JSON.parse(source.toString("utf8", 20, end));
  const binary = source.subarray(end + 8);
  assert(doc.buffers.length === 1 && !doc.buffers[0].uri);
  const chunks = [];
  let length = 0;
  let expanded = 0;

  for (const [index, view] of doc.bufferViews.entries()) {
    const start = view.byteOffset ?? 0;
    const bytes = binary.subarray(start, start + view.byteLength);
    const result = encode(bytes, view, doc.accessors.filter(a => a.bufferView === index));
    if (result) {
      const { mode, count, stride, packed } = result;
      view.extensions = { [extension]: {
        buffer: 0, byteOffset: length, byteLength: packed.length, byteStride: stride, count, mode,
      } };
      view.buffer = 1;
      view.byteOffset = expanded;
      expanded += aligned(bytes.length);
    } else {
      view.byteOffset = length;
    }
    const chunk = result?.packed ?? bytes;
    chunks.push(chunk, Buffer.alloc(aligned(chunk.length) - chunk.length));
    length += aligned(chunk.length);
  }

  if (!expanded) return source;
  (doc.extensionsUsed ??= []).push(extension);
  (doc.extensionsRequired ??= []).push(extension);
  doc.buffers = [{ byteLength: length }, { byteLength: expanded, extensions: { [extension]: { fallback: true } } }];
  const json = Buffer.from(JSON.stringify(doc));
  const header = Buffer.from(source.subarray(0, 20));
  header.writeUInt32LE(28 + aligned(json.length) + length, 8);
  header.writeUInt32LE(aligned(json.length), 12);
  const binHeader = Buffer.from(source.subarray(end, end + 8));
  binHeader.writeUInt32LE(length, 0);
  return Buffer.concat([header, json, Buffer.alloc(aligned(json.length) - json.length, 32), binHeader, ...chunks]);
}

export async function packWorkstation() {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const urls = {};
  for (const name of models) {
    const file = name + ".glb";
    const source = readFileSync(path.join("public/glbs", file));
    const packed = pack(source);
    if (packed.length >= source.length) continue;
    const version = createHash("sha256").update(packed).digest("hex").slice(0, 16);
    const folder = path.join("public/glbs/packed", version);
    mkdirSync(folder, { recursive: true });
    writeFileSync(path.join(folder, file), packed);
    urls[name] = `/glbs/packed/${version}/${file}`;
  }
  return urls;
}
