import { useEffect, useRef, type ComponentProps } from "react";
import { CONFIG } from "@/config/constants";
import type { SceneTarget } from "@/config/sceneHints";
import { discovered } from "@/lib/sceneHints";
import styles from "./sceneAction.module.css";
import hold from "./holdProgress.module.css";

type Props = ComponentProps<"button"> & { label: string; item?: SceneTarget };
type SurfaceHint = { action: string; x: number; y: number };
const hintEvent = "workstation-action";

export function hintSurface(canvas: HTMLCanvasElement, detail: SurfaceHint | null) {
  canvas.dispatchEvent(new CustomEvent(hintEvent, { bubbles: true, detail }));
}

export function SceneAction({ label, item, className = styles.target, onClick, onPointerDown, ...props }: Props) {
  const press = useRef({ x: 0, y: 0 });
  return <button type="button" className={className} aria-label={label} data-scene-action={label} data-scene-item={item} {...props}
    onPointerDown={event => {
      press.current.x = event.clientX;
      press.current.y = event.clientY;
      onPointerDown?.(event);
    }}
    onClick={event => {
      if (event.detail && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > CONFIG.monitor.TAP_SLOP) return;
      onClick?.(event);
      if (item && item !== "deck" && !event.defaultPrevented) discovered.mark(item);
    }} />;
}

export function SceneTooltip() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current!;
    const label = node.querySelector("span")!;
    const hover = matchMedia("(hover: hover) and (pointer: fine)");
    const signal = new AbortController();
    const options = { capture: true, passive: true, signal: signal.signal };
    let active: HTMLElement | null = null;
    let keyboard = false;
    let pinned = false;
    let width = 0, height = 0, x = 0, y = 0;

    function clear() {
      if (!active) return;
      observer.disconnect();
      active = null;
      node.removeAttribute("data-open");
    }
    function position() {
      const left = Math.max(8, Math.min(innerWidth - width - 8, x - width / 2));
      const above = y + height + 32 > innerHeight;
      const top = pinned ? Math.max(8, Math.min(innerHeight - height - 8, y - height / 2)) : above ? y - height - 12 : y + 20;
      node.toggleAttribute("data-pinned", pinned);
      node.toggleAttribute("data-above", above);
      node.style.transform = "translate3d(" + Math.round(left) + "px," + Math.round(top) + "px,0)";
    }
    function render(action: string, charge?: string) {
      const text = `[ ${action} ]`;
      if (!width || label.textContent !== text) {
        label.textContent = text;
        width = node.offsetWidth;
        height = node.offsetHeight;
      }
      if (charge !== undefined) {
        if (label.dataset.fill !== text) label.dataset.fill = text;
        label.style.setProperty("--charge", charge);
      } else if (label.hasAttribute("data-fill")) {
        delete label.dataset.fill;
        label.style.removeProperty("--charge");
      }
      position();
      node.toggleAttribute("data-pointer", !keyboard);
      node.toggleAttribute("data-open", true);
    }
    function update() {
      if (!active || active.closest("[hidden],[inert]")) return clear();
      const { sceneHold, state, charge } = active.dataset;
      if (sceneHold && state === "open") {
        if (label.hasAttribute("data-fill")) label.style.setProperty("--charge", "1");
        return clear();
      }
      if (sceneHold && !keyboard) return render(sceneHold, charge ?? "0");
      const action = active.getAttribute("aria-pressed") === "true" && active.dataset.sceneOn || active.dataset.sceneAction;
      if (action) render(action);
    }
    const observer = new MutationObserver(update);
    function show(target: HTMLElement, fromKeyboard = false) {
      if (target === active && keyboard === fromKeyboard) return position();
      observer.disconnect();
      active = target;
      keyboard = fromKeyboard;
      if (!keyboard) pinned = false;
      const attributeFilter = ["hidden", "inert", "aria-pressed", "data-scene-action"];
      if (target.dataset.sceneHold) attributeFilter.push("data-state", "data-charge");
      observer.observe(target, { attributeFilter });
      update();
    }
    const action = (event: Event) => event.target instanceof Element ? event.target.closest<HTMLElement>("[data-scene-action]:not([data-attached-caption])") : null;
    const point = (event: PointerEvent) => {
      if (!hover.matches || event.pointerType === "touch") return clear();
      const target = action(event);
      if (!target || target.matches("[data-passage]:focus-visible") && target.dataset.state !== "charge") return clear();
      x = event.clientX;
      y = event.clientY;
      show(target);
    };
    document.addEventListener(hintEvent, event => {
      if (!(event.target instanceof HTMLCanvasElement) || !hover.matches) return;
      const hint = (event as CustomEvent<SurfaceHint | null>).detail;
      if (!hint) {
        if (active === event.target) clear();
        return;
      }
      observer.disconnect();
      active = event.target;
      keyboard = pinned = false;
      x = hint.x;
      y = hint.y;
      render(hint.action);
    }, options);
    document.addEventListener("pointerover", event => {
      if (!keyboard || !active) point(event);
    }, options);
    document.addEventListener("pointerdown", event => {
      if (action(event)?.dataset.sceneHold) point(event);
    }, options);
    document.addEventListener("pointermove", event => {
      if (event.target instanceof HTMLButtonElement || (active && !(active instanceof HTMLCanvasElement))) point(event);
    }, options);
    document.addEventListener("pointerout", event => {
      if (keyboard && active === document.activeElement) return;
      if (active && !(event.relatedTarget instanceof Node && active.contains(event.relatedTarget))) clear();
    }, options);
    document.addEventListener("focusin", event => {
      const target = action(event);
      if (!target?.matches(":focus-visible")) return;
      if (target.hasAttribute("data-passage")) return clear();
      const anchor = target.querySelector("[data-focus-anchor]");
      const rect = (anchor ?? target).getBoundingClientRect();
      pinned = Boolean(anchor);
      x = rect.left + rect.width / 2;
      y = pinned ? rect.top + rect.height / 2 : Math.min(innerHeight - 60, rect.bottom);
      show(target, true);
    }, options);
    document.addEventListener("focusout", event => {
      if (event.target === active) clear();
    }, options);
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") clear();
    }, options);
    window.addEventListener("scroll", clear, options);
    window.addEventListener("resize", () => {
      width = 0;
      clear();
    }, options);
    window.addEventListener("blur", clear, options);
    return () => {
      signal.abort();
      observer.disconnect();
    };
  }, []);

  return <div ref={ref} className={styles.tip} aria-hidden="true" role="tooltip"><span className={hold.label} /></div>;
}
