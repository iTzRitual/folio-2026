import { CanvasTexture, SRGBColorSpace } from "three";

let stock: HTMLCanvasElement | undefined;

function surface(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  const page = document.createElement("canvas");
  page.width = w;
  page.height = h;
  const c = page.getContext("2d")!;
  paint(c);
  return page;
}

export function paperTexture() {
  stock ??= printPaper();
  const texture = new CanvasTexture(stock);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function printPaper() {
  return surface(800, 1132, c => {
    const { width, height } = c.canvas;
    const grain = c.createImageData(width, height);
    const { data } = grain;
    const diagonal = width * width + height * height;
    const dx = width / diagonal;
    const dy = height / diagonal;
    let seed = 115;
    for (let y = 0, i = 0; y < height; y++) {
      let t = (y + .5) * dy + .5 * dx;
      for (let x = 0; x < width; x++, t += dx, i += 4) {
        seed = Math.imul(1664525, seed) + 1013904223 | 0;
        const shade = t < .58 ? 255 - 3 * t / .58 : 252 - 9 * (t - .58) / .42;
        const tone = shade + (seed >>> 28) - 8;
        data[i] = data[i + 1] = data[i + 2] = tone;
        data[i + 3] = 255;
      }
    }
    c.putImageData(grain, 0, 0);
    const shadow = c.createRadialGradient(0, 590, 0, 0, 590, 90);
    shadow.addColorStop(0, "#25252544");
    shadow.addColorStop(.55, "#33333318");
    shadow.addColorStop(1, "#33333300");
    c.fillStyle = shadow;
    c.fillRect(0, 500, 90, 180);
  });
}
