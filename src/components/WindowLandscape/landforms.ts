import { BufferAttribute, BufferGeometry, Color } from "three";

const windowHalfWidth = 43;

export function mix(a: number, b: number, amount: number) {
  const t = Math.max(0, Math.min(1, amount));
  const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

export function noise(x: number, z: number) {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export class Landscape {
  private positions: number[] = [];
  private colors: number[] = [];
  private color = new Color();
  private previous = -1;

  private paint(a: number, b: number, c: number, d: number) {
    for (const hex of [a, b, c, d]) {
      if (hex !== this.previous) {
        this.previous = hex;
        this.color.setHex(hex).multiplyScalar(255);
      }
      this.colors.push(Math.round(this.color.r), Math.round(this.color.g), Math.round(this.color.b));
    }
  }

  front(x0: number, x1: number, bottom: number, top: number, depth: number, base: number, crown = base, right = base, upperRight = crown) {
    this.positions.push(x0, bottom, -depth, x1, bottom, -depth, x1, top, -depth, x0, top, -depth);
    this.paint(base, right, upperRight, crown);
  }

  side(x: number, start: number, end: number, bottom: number, top: number, color: number) {
    if (start < end ? x >= windowHalfWidth : x <= -windowHalfWidth) return;
    this.positions.push(x, bottom, -start, x, bottom, -end, x, top, -end, x, top, -start);
    this.paint(color, color, color, color);
  }

  level(x0: number, x1: number, near: number, far: number, y: number, color: number) {
    this.positions.push(x0, y, -near, x1, y, -near, x1, y, -far, x0, y, -far);
    this.paint(color, color, color, color);
  }

  block(x: number, y: number, depth: number, width: number, height: number, length: number, front: number, side: number, cap?: number) {
    const left = x - width / 2, right = x + width / 2;
    const near = depth - length / 2, far = depth + length / 2;
    this.front(left, right, y, y + height, near, front);
    this.side(left, far, near, y, y + height, side);
    this.side(right, near, far, y, y + height, side);
    if (cap !== undefined && y + height < 65) this.level(left, right, near, far, y + height, cap);
    if (y > 30) this.level(left, right, far, near, y, side);
  }

  geometry() {
    const mesh = new BufferGeometry();
    mesh.setAttribute("position", new BufferAttribute(new Float32Array(this.positions), 3));
    mesh.setAttribute("color", new BufferAttribute(new Uint8Array(this.colors), 3, true));
    const indices = new Uint16Array(this.positions.length / 2);
    for (let i = 0, v = 0; i < indices.length; i += 6, v += 4) {
      indices[i] = v;
      indices[i + 1] = indices[i + 3] = v + 1;
      indices[i + 2] = indices[i + 5] = v + 3;
      indices[i + 4] = v + 2;
    }
    mesh.setIndex(new BufferAttribute(indices, 1));
    return mesh;
  }
}
