import { useEffect, useRef, type ComponentProps } from "react";
import { CONFIG } from "@/config/constants";
import styles from "./sceneAction.module.css";

type Props = ComponentProps<"button"> & { label: string };
type SurfaceHint = { action: string; x: number; y: number };
const hintEvent = "workstation-action";

export function hintSurface(canvas: HTMLCanvasElement, detail: SurfaceHint | null) {
  canvas.dispatchEvent(new CustomEvent(hintEvent, { bubbles: true, detail }));
}

export function SceneAction({ label, className = styles.target, onClick, onPointerDown, ...props }: Props) {
  const press = useRef({ x: 0, y: 0 });
  return <button type="button" className={className} aria-label={label} data-scene-action={label} {...props}
    onPointerDown={event => {
      press.current.x = event.clientX;
      press.current.y = event.clientY;
      onPointerDown?.(event);
    }}
    onClick={event => {
      if (event.detail && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > CONFIG.monitor.TAP_SLOP) return;
      onClick?.(event);
    }} />;
}

export function SceneTooltip() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current!;
    const label = node.firstElementChild!;
    const hover = matchMedia("(hover: hover) and (pointer: fine)");
    const signal = new AbortController();
    const options = { capture: true, passive: true, signal: signal.signal };
    let active: HTMLElement | null = null;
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
      const top = above ? y - height - 12 : y + 20;
      node.toggleAttribute("data-above", above);
      node.style.transform = "translate3d(" + Math.round(left) + "px," + Math.round(top) + "px,0)";
    }
    function render(action: string) {
      const text = "[ " + action + " ]";
      if (text !== label.textContent) {
        label.textContent = text;
        width = node.offsetWidth;
        height = node.offsetHeight;
      }
      position();
      node.setAttribute("data-open", "");
    }
    function update() {
      if (!active || active.closest("[hidden],[inert]")) return clear();
      const action = active.getAttribute("aria-pressed") === "true" && active.dataset.sceneOn || active.dataset.sceneAction;
      if (action) render(action);
    }
    const observer = new MutationObserver(update);
    function show(target: HTMLElement) {
      if (target === active) return position();
      observer.disconnect();
      active = target;
      observer.observe(target, { attributeFilter: ["hidden", "aria-pressed", "data-scene-action"] });
      update();
    }
    const action = (event: Event) => event.target instanceof Element ? event.target.closest<HTMLElement>("[data-scene-action]") : null;
    const point = (event: PointerEvent) => {
      if (!hover.matches || event.pointerType === "touch") return clear();
      const target = action(event);
      if (!target) return clear();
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
      x = hint.x;
      y = hint.y;
      render(hint.action);
    }, options);
    document.addEventListener("pointerover", point, options);
    document.addEventListener("pointermove", event => {
      if (event.target instanceof HTMLButtonElement || (active && !(active instanceof HTMLCanvasElement))) point(event);
    }, options);
    document.addEventListener("pointerout", event => {
      if (active && !(event.relatedTarget instanceof Node && active.contains(event.relatedTarget))) clear();
    }, options);
    document.addEventListener("focusin", event => {
      const target = action(event);
      if (!target?.matches(":focus-visible")) return;
      const rect = target.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = Math.min(innerHeight - 60, rect.top + rect.height);
      show(target);
    }, options);
    document.addEventListener("focusout", event => {
      if (event.target === active) clear();
    }, options);
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") clear();
    }, options);
    window.addEventListener("scroll", clear, options);
    window.addEventListener("resize", clear, options);
    window.addEventListener("blur", clear, options);
    return () => {
      signal.abort();
      observer.disconnect();
    };
  }, []);

  return <div ref={ref} className={styles.tip} aria-hidden="true" role="tooltip"><span /></div>;
}
