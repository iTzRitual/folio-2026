import { Html } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, type RefObject } from "react";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { CONFIG } from "@/config/constants";
import { mobileMonitorWidth } from "@/lib/workstationFrame";
import { isCaseStudyActive } from "@/lib/caseStudyStage";
import { useGamingController } from "../Workstation/Gaming";

const origin = (): [number, number] => [0, 0];
const desk = CONFIG.mobile.DESK;

export function MonitorFocus({ framing, onFocus, desktopHost }: {
  desktopHost: RefObject<HTMLDivElement | null>;
  onFocus: (focused: boolean) => void;
  framing: RefObject<{ active: boolean; focused: boolean; zoom: number }>;
}) {
  const size = useThree(state => state.size);
  const gaming = useGamingController();
  const { revealProgressRef } = useHeroTransition();
  const width = mobileMonitorWidth(size.width / size.height, false);
  const enter = useRef<HTMLButtonElement>(null);
  const leave = useRef<HTMLButtonElement>(null);
  const keyboard = useRef<"enter" | "return" | null>(null);
  useEffect(() => {
    const exit = (event: KeyboardEvent) => {
      if (!gaming.session && !event.defaultPrevented && event.key === "Escape") onFocus(false);
    };
    const outside = (event: MouseEvent) => {
      if (gaming.session || !framing.current.focused || event.target instanceof Element && event.target.closest("button, a, label, input, select, dialog")) return;
      const offset = (event.clientY - innerHeight / 2) / (innerWidth * mobileMonitorWidth(innerWidth / innerHeight, true)) - desk.FOCUS_Y;
      if (offset < -.56 || offset > .78) onFocus(false);
    };
    window.addEventListener("keydown", exit);
    window.addEventListener("click", outside);
    return () => {
      window.removeEventListener("keydown", exit);
      window.removeEventListener("click", outside);
    };
  }, [framing, gaming, onFocus]);

  useFrame(() => {
    const lens = framing.current;
    const visible = lens.active && revealProgressRef.current >= desk.INTERACTION_START && !gaming.session && !isCaseStudyActive();
    const hideEnter = !visible || lens.focused || lens.zoom > 0;
    const hideLeave = !visible || !lens.focused;
    if (desktopHost.current?.hidden !== hideLeave) desktopHost.current?.toggleAttribute("hidden", hideLeave);
    if (enter.current && enter.current.hidden !== hideEnter) enter.current.hidden = hideEnter;
    if (leave.current && leave.current.hidden !== hideLeave) {
      leave.current.hidden = hideLeave;
      if (!hideLeave && keyboard.current === "enter") {
        leave.current.focus({ preventScroll: true });
        keyboard.current = "return";
      }
    }
    if (keyboard.current === "return" && !hideEnter) {
      enter.current?.focus({ preventScroll: true });
      keyboard.current = null;
    }
    if (!lens.active && !gaming.session) keyboard.current = null;
  }, .1);
  return (
    <Html calculatePosition={origin} wrapperClass="workstation-control-overlay" zIndexRange={[3, 3]}>
      <button ref={enter} hidden type="button" data-scene-item="screen" aria-label="Log in to CRT"
        style={{
          width: width * 135 + "vw",
          height: width * 136 + "vw",
          top: `calc(50dvh + ${(desk.SCREEN_Y + .093) * width * 100}vw)`,
        }}
        className="absolute left-[50vw] -translate-x-1/2 -translate-y-1/2 cursor-zoom-in rounded-lg focus-visible:outline-2 focus-visible:outline-white"
        onClick={event => {
          event.stopPropagation();
          if (!framing.current.active) return;
          keyboard.current = event.detail ? null : "enter";
          onFocus(true);
        }} />
      <button ref={leave} hidden type="button" aria-label="Back to desk"
        className="absolute left-[50vw] flex h-11 -translate-x-1/2 cursor-pointer items-center gap-2 rounded-full border border-white/25 bg-black/55 px-5 text-sm font-medium whitespace-nowrap text-white backdrop-blur-md"
        style={{ top: "calc(100dvh - max(4dvh, env(safe-area-inset-bottom)) - 44px)" }}
        onClick={event => {
          event.stopPropagation();
          onFocus(false);
        }}>
        <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" fill="none" aria-hidden="true">
          <path d="M7 3 2 8l5 5M2 8h12" />
        </svg>
        Desk
      </button>
      <div ref={desktopHost} hidden />
    </Html>
  );
}
