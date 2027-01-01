import { appearance } from "@/lib/crtAppearance";
import type { AppItem } from "@/lib/crtApps/items";
import type { drawToolbox } from "@/lib/crtApps/toolbox";
import { favorites, files, historyApps, icons, languages, sessions, tools, type Tool, type Variant } from "./studies";

export function study(variant: Variant, selection: number) {
  const targets: AppItem[] = [];
  const all = (1 << files.length) - 1;
  const defaults = files.map((file, i) => selection & (1 << i) ? file.app : file.opensWith);
  const caption = selection < tools.length ? favorites[tools[selection]] : languages[selection - tools.length]?.[2];
  const pressed = (i: number) => variant === "B" ? (i < 2 ? selection === (i ? 0 : all) : undefined) : selection === i;
  const target = (label: string, x: number, y: number, width: number, height: number) => {
    targets.push({ label, x, y, width, height, id: variant + targets.length });
  };
  if (variant === "A") {
    tools.forEach((app, i) => target(app, 317 + i * 115, 145, 112, 111));
    languages.forEach(([language, stack], i) => target(language + " · " + stack, 317, 336 + i * 46, 686, 46));
  } else if (variant === "B") {
    target("Original apps", 727, 97, 137, 46);
    target("Today’s defaults", 864, 97, 138, 46);
    files.forEach((file, i) => {
      const current = defaults[i];
      target(file.name + " · " + file.stack + " · Opens with " + current, 317, 193 + i * 71, 686, 71);
    });
  } else {
    sessions.forEach((project, i) => target(project.name, 316 + i * 175, 150, 161, 130));
  }

  function change(index: number) {
    if (variant !== "B") return index;
    if (index < 2) return index ? 0 : all;
    return selection ^ (1 << (index - 2));
  }

  const paint: typeof drawToolbox = (ctx, mode, phone, active, image) => {
    const p = appearance(ctx);
    const text = (value: string, x: number, y: number, size: number, weight = 400, color = p.ink, align: CanvasTextAlign = "left", max = 680) => {
      ctx.font = weight + " " + size + "px system-ui, sans-serif";
      ctx.textAlign = align;
      ctx.fillStyle = color;
      ctx.fillText(value, x, y, max);
    };
    const rect = (x: number, y: number, w: number, h: number, r: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fill();
    };
    const icon = (app: Tool, cx: number, cy: number, side: number) => {
      const logo = image(icons[app]);
      const size = side * (app === "Gemini" ? .92 : 1.18);
      if (logo) ctx.drawImage(logo, cx - size / 2, cy - size / 2, size, size);
    };
    const hot = (index: number) => active(targets[index].id);
    const rule = (y: number) => rect(326, y, 669, 1, 0, p.divider);
    const title = (value: string) => text(value, 325, 117, 36, 680);
    if (variant === "A") {
      title("Daily drivers");
      tools.forEach((app, i) => {
        const { x, width } = targets[i];
        if (hot(i) || selection === i) rect(x, 145, width, 111, 18, p.hover);
        icon(app, x + width / 2, 185, 62);
        text(app, x + width / 2, 239, 20, 500, p.ink, "center");
      });
      text("Preferred languages", 325, 301, 28, 630);
      languages.forEach(([name, stack], i) => {
        const index = tools.length + i;
        const { x, y, width, height } = targets[index];
        const selected = selection === index;
        if (selected || hot(index)) rect(x, y, width, height, 11, selected ? p.focus : p.hover);
        if (i && !selected && !hot(index) && selection !== index - 1 && !hot(index - 1)) rule(y);
        text(name, x + 12, y + 23, 22, 560);
        text(stack, 539, y + 23, 21, 400, p.secondary);
        if (!i) text("✓  Default", 989, y + 23, 20, 550, p.accent, "right");
      });
      text(caption, 328, 600, 22, 480, p.accent, "left", 668);
    } else if (variant === "B") {
      title("Open with");
      rect(727, 97, 275, 46, 14, p.hover);
      for (const [i, label] of ["Original", "Today"].entries()) {
        const x = 730 + 135 * i;
        if (pressed(i)) rect(x, 100, 134, 40, 11, p.elevated);
        text(label, x + 67, 120, 21, 550, hot(i) ? p.accent : p.ink, "center");
      }
      text("File", 326, 173, 20, 550, p.secondary);
      text("Built with", 576, 173, 20, 550, p.secondary);
      text("Default app", 830, 173, 20, 550, p.secondary);
      files.forEach((file, i) => {
        const { x, y, width, height } = targets[i + 2];
        const app = defaults[i];
        const cy = y + height / 2;
        if (hot(i + 2)) rect(x, y, width, height, 12, p.hover);
        rule(y);
        icon(file.app, x + 29, cy, 38);
        text(file.name, x + 62, cy, 21, 550, p.ink, "left", 184);
        const [first, ...rest] = file.stack.split(", ");
        text(first, 576, cy - 13, 21, 500);
        text(rest.join(", "), 576, cy + 14, 19, 400, p.secondary);
        rect(820, cy - 23, 175, 46, 12, hot(i + 2) ? p.focus : p.elevated);
        icon(app, 846, cy, 30);
        text(app, 869, cy, 20, 540, p.ink, "left", 94);
        ctx.strokeStyle = p.secondary;
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        for (const d of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(970, cy + 3 * d);
          ctx.lineTo(975, cy + 8 * d);
          ctx.lineTo(980, cy + 3 * d);
          ctx.stroke();
        }
      });
    } else {
      title("Recently visited");
      sessions.forEach(({ name, preview }, i) => {
        const { x, y, width } = targets[i];
        const selected = i === selection;
        if (selected || hot(i)) rect(x - 4, y - 4, width + 8, 100, 16, selected ? p.accent : p.secondary);
        ctx.save();
        rect(x, y, width, 92, 12, p.strip);
        ctx.clip();
        const thumb = image(preview);
        if (thumb) {
          const scale = Math.max(width / thumb.width, 92 / thumb.height);
          const w = thumb.width * scale, h = thumb.height * scale;
          ctx.drawImage(thumb, x + (width - w) / 2, y + (92 - h) / 2, w, h);
        }
        ctx.restore();
        text(name, x + width / 2, 267, 21, 550, selected ? p.accent : p.ink, "center", width);
      });
      const project = sessions[selection];
      icon(project.app, 350, 325, 39);
      text(project.app + "   ·   " + project.stack, 384, 325, 22, 480, p.ink, "left", 615);
      text("Browsing history", 325, 392, 28, 630);
      project.history.forEach((entry, i) => {
        const y = 449 + 48 * i;
        rule(y - 24);
        text(["01:12", "01:14", "01:16", "01:17"][i], 325, y, 19, 450, p.secondary);
        icon(historyApps[i], 417, y, 31);
        text(historyApps[i], 445, y, 20, 570);
        text(entry, 547, y, 21, 420, p.ink, "left", 454);
      });
    }
  };
  return { targets, change, paint, defaults, caption, pressed };
}
