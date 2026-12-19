import { CanvasTexture, SRGBColorSpace } from "three";
import { headerContent, heroContent } from "@/data/content";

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

function star(c: CanvasRenderingContext2D, x: number, y: number, size: number) {
  c.save();
  c.translate(x, y);
  for (let i = 0; i < 8; i++) {
    c.fillRect(-size, -size * .105, size * 2, size * .21);
    c.rotate(Math.PI / 8);
  }
  c.restore();
}

export function printContact() {
  return surface(960, 1200, c => {
    c.scale(1.2, 1.2);
    const stock = c.createLinearGradient(0,0,550,1000);
    stock.addColorStop(0, "#ffecc8");
    stock.addColorStop(.45, "#fff8e6");
    stock.addColorStop(1, "#f5ebd1");
    c.fillStyle = stock;
    c.fillRect(0,0,800,1000);
    c.fillStyle = ink;
    c.font = "bold 30px monospace";
    c.fillText("NM — 01", 46, 74);
    c.fillText("FOLIO    /    2026", 425, 74);
    c.fillRect(46,102,708,4);
    c.font = "900 153px Arial, sans-serif";
    c.letterSpacing = "-10px";
    const [first, last] = heroContent.title.split(" ");
    c.fillText(first, 35, 258);
    c.fillText(last, 35, 398, 718);
    c.fillStyle = vermilion;
    star(c, 660, 204, 76);
    c.fillStyle = ink;
    c.font = "italic 46px Georgia, serif";
    c.letterSpacing = "-1.7px";
    c.fillText(heroContent.professions[1], 48, 480);
    c.fillRect(46,531,708,3);
    c.font = "bold 54px Arial, sans-serif";
    c.letterSpacing = "-2px";
    c.fillText(headerContent.contact.href.slice(7), 46, 630, 651);
    c.fillText("↗",702,630);
    c.fillRect(46,647,651,3);
    c.fillStyle = vermilion;
    c.fillRect(45,727,710,190);
    c.fillStyle = ink;
    c.font = "bold 78px Arial, sans-serif";
    c.letterSpacing = "-4px";
    c.fillText("Download CV", 78, 847);
    c.fillRect(665,777,10,75);
    c.beginPath();
    c.moveTo(629,819); c.lineTo(670,860); c.lineTo(711,819);
    c.lineWidth = 10; c.strokeStyle = ink; c.stroke();
    c.fillRect(45,957,710,3);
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
