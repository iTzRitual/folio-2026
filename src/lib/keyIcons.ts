type Context = CanvasRenderingContext2D;

function stroke(c: Context, ...points: number[]) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.stroke();
}

function box(c: Context, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.stroke();
}

function point(c: Context, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

function monitor(c: Context, t: number) {
  const pulse = Math.sin(Math.PI * t);
  c.beginPath();
  c.moveTo(-10, 17);
  c.lineTo(10, 17);
  c.moveTo(0, 13);
  c.lineTo(0, 17);
  c.stroke();
  c.beginPath();
  c.roundRect(-19, -16, 38, 28, 6);
  c.stroke();
  c.save();
  c.translate(0, -2);
  const flash = pulse ** 6;
  if (flash > 0) {
    c.globalAlpha = flash;
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(-14, 0);
    c.lineTo(14, 0);
    c.stroke();
  }
  c.globalAlpha = 1 - flash;
  c.scale(1 + pulse * 0.06, 1 - pulse ** 4 * 0.86);
  c.lineWidth = 2.85;
  c.beginPath();
  c.moveTo(-7, -5);
  c.lineTo(-12, 0);
  c.lineTo(-7, 5);
  c.moveTo(7, -5);
  c.lineTo(12, 0);
  c.lineTo(7, 5);
  c.moveTo(2, -7);
  c.lineTo(-2, 7);
  c.stroke();
  c.restore();
}

function skull(c: Context, t: number) {
  const turn = Math.sin(Math.PI * t) ** 2;
  const x = -2.45 + turn * 5.2;
  c.rotate((turn - 0.5) * 0.16);
  c.beginPath();
  c.moveTo(0, -17);
  c.bezierCurveTo(10, -17, 16, -11, 16, -3);
  c.quadraticCurveTo(16, 5, x + 10, 8);
  c.lineTo(x + 9, 13);
  c.quadraticCurveTo(x + 9, 17, x + 5, 17);
  c.lineTo(x - 5, 17);
  c.quadraticCurveTo(x - 9, 17, x - 9, 13);
  c.lineTo(x - 10, 8);
  c.quadraticCurveTo(-16, 5, -16, -3);
  c.bezierCurveTo(-16, -11, -10, -17, 0, -17);
  c.closePath();
  c.moveTo(x - 3, 13);
  c.lineTo(x - 3, 17);
  c.moveTo(x + 3, 13);
  c.lineTo(x + 3, 17);
  c.stroke();
  for (const sign of [-1, 1]) {
    c.beginPath();
    c.ellipse(x + sign * 6.3, -0.5, 4.2 - sign * x * 0.32, 4.4, 0.27 * sign, 0, Math.PI * 2);
    c.fill();
  }
  c.beginPath();
  c.moveTo(x, 3.2);
  c.lineTo(x - 2.6, 8.3);
  c.lineTo(x + 2.6, 8.3);
  c.fill();
}

function pointer(c: Context, t: number) {
  const p = Math.sin(Math.PI * t);
  c.translate(5 * p, -3 * p);
  c.rotate(-0.16 + 0.2 * p);
  c.beginPath();
  c.moveTo(-11, -15);
  c.lineTo(15, 3);
  c.lineTo(4, 5);
  c.lineTo(-2, 16);
  c.closePath();
  c.stroke();
  if (p > 0) {
    c.globalAlpha = p * p;
    stroke(c, -18, -9, -22 - 3 * p, -6);
    stroke(c, -4, -19, -2, -23 - 2 * p);
    stroke(c, -16, -19, -20 - 2 * p, -22 - 2 * p);
  }
}

function phone(c: Context, t: number) {
  box(c, -10, -16, 20, 32, 4);
  stroke(c, -2, -11.8, 2, -11.8);
  stroke(c, -2, 11.8, 2, 11.8);
  const beam = Math.sin(t * Math.PI);
  if (beam < 0.001) return;
  c.globalAlpha = Math.min(1, beam * 2.7);
  for (let i = -6; i <= 6; i += 3) {
    c.lineWidth = i === 0 || i === 6 ? 1 : 1.9;
    stroke(c, i, -4, i, 4);
  }
  c.lineWidth = 2;
  const y = t * 22 - 11;
  stroke(c, -15, y, 15, y);
}

function video(c: Context, t: number) {
  const a = Math.sin(t * Math.PI);
  box(c, -18, -12, 36, 25, 5);
  c.save();
  c.translate(0, 0.4);
  c.scale(1 - 0.17 * a, 1 - 0.17 * a);
  c.beginPath();
  c.moveTo(-4, -6.8);
  c.lineTo(7, 0);
  c.lineTo(-4, 6.8);
  c.closePath();
  c.fill();
  c.restore();
  if (a > 0.001) {
    c.globalAlpha = Math.min(1, 2.4 * a);
    c.lineWidth = 2.6;
    stroke(c, -15, 18, 30 * t - 15, 18);
    point(c, 30 * t - 15, 18, 2.4);
  }
}

function connect(c: Context, t: number) {
  const pulse = Math.sin(Math.PI * t);
  const arm = 6 * pulse;
  box(c, -19, -14, 15, 12, 2.5);
  box(c, 4, 2, 15, 12, 2.5);
  stroke(c, 3, -8, 12 + arm, -8, 12 + arm, -4);
  stroke(c, -3, 8, -12 - arm, 8, -12 - arm, 4);
  if (pulse > 0.001) {
    c.globalAlpha = Math.min(1, pulse * 2);
    point(c, -4 + 8 * t, -7 + 14 * t, 2.7);
  }
}

function spark(c: Context, phase: number) {
  const pulse = Math.sin(Math.PI * phase);
  c.save();
  c.translate(-3, 2);
  c.rotate(pulse * 0.2);
  c.scale(1 + 0.1 * pulse, 1 + 0.1 * pulse);
  c.beginPath();
  c.moveTo(0, -15);
  for (let i = 0; i < 4; i++) {
    c.bezierCurveTo(2, -5, 5, -2, 15, 0);
    c.rotate(Math.PI / 2);
  }
  c.closePath();
  c.stroke();
  c.restore();
  c.save();
  c.translate(11, -11);
  c.rotate((phase * Math.PI) / 2);
  c.beginPath();
  c.moveTo(0, -5);
  c.lineTo(0, 5);
  c.moveTo(-5, 0);
  c.lineTo(5, 0);
  c.stroke();
  c.restore();
}

export const keyIcons = [monitor, pointer, phone, skull, video, connect, spark] as const;
