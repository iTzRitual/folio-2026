import { CONFIG } from "@/config/constants";

export type WindowControl = "close" | "minimize";
export type EditorTarget = WindowControl | "files" | "source";
export type DockFocus = { kind: "dock"; index: number; disabled: boolean };
export type MenuName = "actions" | "go";
export type MenuFocus = { kind: "menu"; name: MenuName; item: number | null };
export type ToolbarFocus = MenuFocus | { kind: "safari"; control: WindowControl; x: number; y: number; radius: number };
export type DesktopFocus = { kind: "game"; id: string } | DockFocus | ToolbarFocus | { kind: "app"; id: string } | { kind: "vscode"; control: EditorTarget };

export function focusFrame(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number, stroke: number) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.strokeStyle = "#050b16";
  ctx.lineWidth = stroke * 1.8;
  ctx.stroke();
  ctx.strokeStyle = "#f4fbff";
  ctx.lineWidth = stroke;
  ctx.stroke();
  ctx.restore();
}

export function windowControls(layout: { x: number; y: number; chromeHeight: number }, scale: number) {
  const { x, y, chromeHeight } = layout;
  const radius = chromeHeight * CONFIG.workstation.BROWSER_CONTROL_RADIUS_MULT * scale;
  const gap = chromeHeight * CONFIG.workstation.BROWSER_CONTROL_GAP_MULT * scale;
  return {
    x: x + chromeHeight * CONFIG.workstation.BROWSER_SIDE_PADDING_MULT,
    y: y + chromeHeight / 2,
    pitch: radius * 2 + gap,
    radius,
  };
}

export function focusWindowControl(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  const r = radius * 1.58;
  focusFrame(ctx, x - r, y - r, 2 * r, 2 * r, r, Math.max(2, radius * .4));
}
