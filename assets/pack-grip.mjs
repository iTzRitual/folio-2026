import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { MeshoptEncoder } from "meshoptimizer/encoder";

await MeshoptEncoder.ready;
const [, , target, ...sources] = process.argv;
const extension = "EXT_meshopt_compression";
const accessors = [];
const bufferViews = [];
const chunks = [];
let packed = 0;
let expanded = 0;

function encode(values, size, stride, mode, filter, info) {
  const raw = new Uint8Array(values.buffer, values.byteOffset, values.byteLength);
  const buffer = Buffer.from(MeshoptEncoder.encodeGltfBuffer(raw, size, stride, mode));
  const compressed = { buffer: 0, byteLength: buffer.length, byteOffset: packed, byteStride: stride, count: size, mode, filter };
  const padding = (4 - buffer.length % 4) % 4;
  chunks.push(buffer, Buffer.alloc(padding));
  packed += buffer.length + padding;
  const bufferView = bufferViews.length;
  const byteLength = stride * size;
  bufferViews.push({ buffer: 1, byteOffset: expanded, byteLength, extensions: { [extension]: compressed } });
  expanded += Math.ceil(byteLength / 4) * 4;
  accessors.push({ bufferView, count: size, ...info });
  return accessors.length - 1;
}

function pack(file) {
  const bytes = readFileSync(file);
  const count = bytes.readUInt32LE(0);
  const indices = bytes.readUInt32LE(4);
  const poses = bytes.readUInt32LE(8);
  let offset = 12;

  function read(Type, size) {
    const values = new Type(bytes.buffer, bytes.byteOffset + offset, size);
    offset += values.byteLength;
    return values;
  }

  const points = read(Float32Array, count * 3);
  const normals = read(Float32Array, count * 3);
  const colors = read(Uint8Array, count * 4);
  const faces = read(Uint32Array, indices);
  const [mapping, total] = MeshoptEncoder.reorderMesh(faces, true, true);

  if (total > 65535) throw new RangeError("Grip mesh exceeds the 16-bit index limit");

  function attribute(source, position = false) {
    const color = source instanceof Uint8Array;
    const width = color ? 4 : 3;
    const data = new source.constructor(total * width);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < count; i++) {
      if (mapping[i] >= total) continue;
      for (let k = 0; k < width; k++) {
        const value = source[width * i + k];
        data[width * mapping[i] + k] = value;
        if (position) {
          min[k] = Math.min(min[k], value);
          max[k] = Math.max(max[k], value);
        }
      }
    }
    if (color) return encode(data, total, 4, "ATTRIBUTES", "NONE", { type: "VEC4", componentType: 5121, normalized: true });
    const vectors = MeshoptEncoder.encodeFilterExp(data, total, 12, position ? 19 : 12, "SharedComponent");
    return encode(vectors, total, 12, "ATTRIBUTES", "EXPONENTIAL", {
      type: "VEC3", componentType: 5126, ...(position && { min, max }),
    });
  }

  const primitive = {
    attributes: { POSITION: attribute(points, true), NORMAL: attribute(normals), COLOR_0: attribute(colors) },
    indices: encode(new Uint16Array(faces), indices, 2, "TRIANGLES", "NONE", { type: "SCALAR", componentType: 5123 }),
    targets: poses ? Array.from({ length: poses }, () => ({
      POSITION: attribute(read(Float32Array, count * 3), true),
      NORMAL: attribute(read(Float32Array, count * 3)),
    })) : undefined,
  };
  return { primitives: [primitive], weights: poses ? Array(poses).fill(0) : undefined };
}

const meshes = sources.map(pack);
const nodes = sources.map((source, mesh) => ({ name: basename(source), mesh }));
const gltf = {
  asset: { version: "2.0" },
  extensionsUsed: [extension], extensionsRequired: [extension],
  scene: 0, scenes: [{ nodes: nodes.map(node => node.mesh) }], nodes, meshes,
  buffers: [{ byteLength: packed }, { byteLength: expanded, extensions: { [extension]: { fallback: true } } }],
  accessors, bufferViews,
};
const json = Buffer.from(JSON.stringify(gltf));
const length = Math.ceil(json.length / 4) * 4;
const header = Buffer.alloc(20, 0);
header.write("glTF");
header.writeUInt32LE(2, 4);
header.writeUInt32LE(length + packed + 28, 8);
header.writeUInt32LE(length, 12);
header.write("JSON", 16);
const binary = Buffer.alloc(8, 0);
binary.writeUInt32LE(packed, 0);
binary.write("BIN", 4);
writeFileSync(target, Buffer.concat([header, json, Buffer.alloc(length - json.length, 32), binary, ...chunks]));
