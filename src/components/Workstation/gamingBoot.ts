import { CONFIG } from "@/config/constants";

const timing = CONFIG.gaming;
const background = "#06150b";
const phosphor = "#89fdaa";
const size = 960;
const steps = timing.BOOT_FRAMES;
const glitchFrames: readonly number[] = timing.GLITCH_FRAMES;

export function createBoot(canvas: HTMLCanvasElement) {
  canvas.width = size;
  canvas.height = size * .75;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("Missing terminal display");
  let previous = -1;

  return (progress: number, reduced: boolean) => {
    const step = reduced ? steps : Math.min(steps, Math.floor(progress * timing.BOOT_RATE));
    if (previous === step) return false;
    previous = step;
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const open = Math.min(1, step / timing.WINDOW_OPEN);
    const expand = Math.min(1, Math.max(0, (step - timing.WINDOW_EXPAND) / (timing.DISPLAY_TAKEOVER - timing.WINDOW_EXPAND)));
    const w = 736 + 224 * expand;
    const h = (352 + 368 * expand) * (1 - (1 - open) ** 3);
    const x = cx - w / 2;
    const y = cy - h / 2;
    pen.clearRect(0, 0, canvas.width, canvas.height);
    if (!step) return true;
    pen.save();
    pen.fillStyle = "rgba(4,17,10,0.28)";
    pen.fillRect(0, 0, size, cy * 2);
    pen.fillStyle = background;
    pen.fillRect(x, y, w, h);
    pen.translate(cx, cy);
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    if (step < timing.DISPLAY_TAKEOVER) {
      pen.lineWidth = 4;
      pen.strokeStyle = phosphor;
      pen.strokeRect(-w / 2, -h / 2, w, h);
      pen.fillStyle = phosphor;
      pen.fillRect(-w / 2, -h / 2, w, 53);
      pen.fillStyle = background;
      pen.font = "bold 30px monospace";
      pen.fillText(">_ TERMINAL                   [x]", 0, -h / 2 + 28);
      if (step >= 3) {
        pen.fillStyle = phosphor;
        pen.font = "bold 49px monospace";
        pen.fillText(step < timing.WINDOW_OPEN ? "> SCAN _" : "! UNAUTHORIZED PROCESS", 0, -23);
        pen.font = "bold 41px monospace";
        if (step > 7) pen.fillText("PID 0000  /  NULL_", 0, 64);
      }
    } else {
      const scale = Math.min(1, aspect / .45);
      pen.scale(scale, scale);
      pen.font = "20px monospace";
      pen.fillStyle = "#7cde99";
      pen.fillText("NM  /  LINE 01", 0, -117);
      pen.font = "bold 92px monospace";
      pen.shadowColor = "#7cde9980";
      pen.shadowBlur = 12;
      pen.fillStyle = phosphor;
      pen.fillText("NULL".slice(0, 1 + Math.floor((step - timing.DISPLAY_TAKEOVER) / 2)) + "_", 0, -32);
      pen.shadowBlur = 0;
      pen.font = "bold 22px monospace";
      pen.fillStyle = "#cbffda";
      pen.fillText(step < timing.HOST_LINK ? "> override display" : "> link host", 0, 43);
      for (let i = 0; i < 30; i++) {
        pen.fillStyle = i < 30 * (step - timing.DISPLAY_TAKEOVER) / (steps - timing.DISPLAY_TAKEOVER) ? phosphor : "#346547";
        pen.fillRect(i * 9 - 134, 83, 7, 10);
      }
      if (aspect >= .65) {
        pen.fillStyle = "#53a76a";
        pen.font = "18px monospace";
        pen.fillText("[  FOLIO / 2026  ]", -290, -257);
        pen.fillText("TTY  00", 338, -257);
        pen.fillRect(-382, -232, 764, 2);
        pen.fillRect(-382, 230, 764, 2);
      }
    }
    pen.restore();
    if (glitchFrames.includes(step)) {
      const shift = step % 2 ? 18 : -9;
      for (const [y, h, dx] of [[cy - 61, 8, shift], [cy - 30, 3, -shift], [cy + 41, 5, shift / 2]]) {
        pen.drawImage(canvas, 0, y, size, h, dx, y, size, h);
      }
    }
    return true;
  };
}
