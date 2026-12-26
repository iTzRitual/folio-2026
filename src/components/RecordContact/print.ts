import { CanvasTexture, SRGBColorSpace } from "three";

function surface(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  const page = document.createElement("canvas");
  page.width = w;
  page.height = h;
  const c = page.getContext("2d")!;
  paint(c);
  const texture = new CanvasTexture(page);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function paperTexture() {
  return surface(800, 1132, c => {
    const { width, height } = c.canvas;
    const stock = c.createLinearGradient(0, 0, width, height);
    stock.addColorStop(0, "#fff");
    stock.addColorStop(.58, "#fcfcfc");
    stock.addColorStop(1, "#f3f3f3");
    c.fillStyle = stock;
    c.fillRect(0, 0, width, height);
    const grain = c.getImageData(0, 0, width, height);
    let seed = 115;
    for (let i=0; i<grain.data.length; i+=4) {
      seed = Math.imul(1664525, seed) + 1013904223 | 0;
      const fleck = (seed >>> 28) - 8;
      for (let j=0; j<3; j++) grain.data[i+j] += fleck;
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
