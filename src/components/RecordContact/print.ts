import { sheetHeight, sheetWidth } from "./letterPose";
import { CanvasTexture, SRGBColorSpace } from "three";

const ink = "#161619";
const vermilion = "#ff4926";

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
  return surface(sheetWidth * 2, sheetHeight * 2, c => {
    const { width, height } = c.canvas;
    const stock = c.createLinearGradient(0, 0, width, height);
    stock.addColorStop(0, "#fff");
    stock.addColorStop(.58, "#f8f8f7");
    stock.addColorStop(1, "#e8e8e8");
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
    const shadow = c.createRadialGradient(12, 694, 0, 12, 694, 101);
    shadow.addColorStop(0, "#25252544");
    shadow.addColorStop(.55, "#33333318");
    shadow.addColorStop(1, "#33333300");
    c.fillStyle = shadow;
    c.fillRect(0, 593, 118, 206);
  });
}

export function pressVinyl() {
  return surface(768,768,c => {
    c.translate(384,384);
    const reflection = c.createConicGradient(.22,0,0);
    for (let i=0;i<2;i++) {
      for (const [t,color] of [[0,"#111117"],[.33,"#272632"],[.46,"#5b5860"],[.59,"#25242e"],[.89,"#111115"]] as const) {
        reflection.addColorStop((i+t)/2,color);
      }
    }
    c.fillStyle = reflection;
    c.fillRect(-384,-384,768,768);
    for (let r=128;r<381;r+=2) {
      c.strokeStyle = r%48<4 ? "#050508ad" : "#b9b8cb35";
      c.beginPath(); c.arc(0,0,r,0,2*Math.PI); c.stroke();
    }
  });
}

export function printLabel() {
  return surface(256,256,c => {
    c.translate(128,128);
    c.fillStyle = vermilion;
    c.fillRect(-128,-128,256,256);
    c.fillStyle = ink;
    c.beginPath();
    c.moveTo(-26,-98); c.lineTo(35,-62); c.lineTo(-26,-26); c.fill();
    c.font = "bold 26px Arial";
    c.textAlign="center";
    c.fillText("AFTERGLOW",0,55);
    c.font = "15px monospace";
    c.fillText("33 ⅓ RPM",0,82);
  });
}
