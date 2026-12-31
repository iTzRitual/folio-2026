import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { PARK_BUILDER } from "@/config/parkBuilder";
import { Icon } from "../Icons";
import { copySketch } from "../Share";
import { Viewport, type Frame } from "../viewport";
import { limit, original, positionHash, readPosition, type Pose } from "./pose";
import css from "./placement.module.css";

type Drag = {
  start: Pose; x: number; y: number; id: number;
  kind: "move" | "turn" | "view" | "pan";
};

const { step } = PARK_BUILDER.zoom;
const modes = [["top", "Z góry"], ["3d", "3D"]] as const;

export default function Placement() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const marks = useRef<HTMLCanvasElement>(null);
  const viewport = useRef<Viewport | null>(null);
  const drag = useRef<Drag | null>(null);
  const [pose, setPose] = useState(() => readPosition(location.hash));
  const [frame, setFrame] = useState<Frame>();
  const [status, setStatus] = useState("");
  const [manual, setManual] = useState("");
  const [error, setError] = useState(false);

  useLayoutEffect(() => {
    const node = canvas.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      viewport.current?.zoomBy(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * .002), e.clientX, e.clientY);
    };
    const load = () => setPose(readPosition(location.hash));
    try {
      viewport.current = new Viewport(node, marks.current!, setFrame, true);
      viewport.current.fit("top");
    } catch {
      queueMicrotask(() => setError(true));
    }
    node.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("hashchange", load);
    return () => {
      node.removeEventListener("wheel", wheel);
      window.removeEventListener("hashchange", load);
      viewport.current?.destroy();
      viewport.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    viewport.current?.placeBowl(pose.x, pose.z, pose.r);
    const id = setTimeout(() => history.replaceState(history.state, "", positionHash(pose)), 160);
    return () => clearTimeout(id);
  }, [pose]);

  useEffect(() => {
    if (!status) return;
    const id = setTimeout(() => setStatus(""), 2500);
    return () => clearTimeout(id);
  }, [status]);

  function update(p: Pose) {
    setStatus("");
    setManual("");
    setPose(limit(p));
  }

  function begin(e: PointerEvent<HTMLCanvasElement>) {
    if (!viewport.current || !e.isPrimary || drag.current) return;
    const { clientX: x, clientY: y, pointerId: id } = e;
    const hit = viewport.current.onBowl(x, y);
    const kind = e.button === 1 ? "pan" : e.shiftKey || e.button === 2 ? "turn" : hit ? "move" : "view";
    e.currentTarget.setPointerCapture(id);
    drag.current = { x, y, id, start: pose, kind };
  }

  function move(e: PointerEvent<HTMLCanvasElement>) {
    const d = drag.current, v = viewport.current;
    if (!d || d.id !== e.pointerId || !v) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (d.kind === "turn") return update({ ...d.start, r: d.start.r + dx * .2 });
    if (d.kind === "move") {
      const delta = v.atDeck(e.clientX, e.clientY).sub(v.atDeck(d.x, d.y));
      return update({ ...d.start, x: d.start.x + delta.x, z: d.start.z + delta.z });
    }
    if (d.kind === "pan") v.pan(dx, dy);
    else v.orbit(dx, dy);
    d.x = e.clientX;
    d.y = e.clientY;
  }

  async function copy() {
    const url = new URL(location.href);
    url.hash = positionHash(pose);
    if (await copySketch(url.href)) setStatus("Skopiowano link");
    else setManual(url.href);
  }

  return <main className={css.app} lang="pl">
    <header>
      <Link href="/park-builder" aria-label="Wróć do Park Buildera"><Icon name="arrow" /><span>Park Builder</span></Link>
      <h1>Alamosa</h1>
      <button onClick={() => update(original)} aria-label="Przywróć ustawienie gry" title="Przywróć ustawienie gry">
        <Icon name="undo" /><span>Reset</span>
      </button>
      <button className={css.copy} onClick={copy} aria-label="Kopiuj link z ustawieniem">
        <Icon name={status ? "check" : "copy"} /><span aria-live="polite">{status || "Kopiuj link"}</span>
      </button>
    </header>
    <div className={css.stage}>
      <canvas ref={canvas} tabIndex={0} aria-label="Ustawienie Alamosy. Przesuwaj strzałkami, obracaj Q i E."
        onContextMenu={e => e.preventDefault()} onPointerDown={begin} onPointerMove={move}
        onLostPointerCapture={e => { if (drag.current?.id === e.pointerId) drag.current = null; }}
        onKeyDown={e => {
          if (e.metaKey || e.altKey || e.ctrlKey) return;
          const amount = e.shiftKey ? 1 : .1, { x, z, r } = pose;
          const keys: Record<string, Partial<Pose>> = {
            arrowleft: { x: x - amount }, arrowright: { x: x + amount },
            arrowup: { z: z - amount }, arrowdown: { z: z + amount },
            q: { r: r - amount }, e: { r: r + amount },
          };
          const value = keys[e.key.toLowerCase()];
          if (value) { e.preventDefault(); update({ ...pose, ...value }); }
        }} />
      <canvas ref={marks} aria-hidden="true" />
      {error && <p role="alert">Nie udało się uruchomić WebGL. Odśwież stronę w przeglądarce z obsługą 3D.</p>}
      <div className={css.views}>
        {modes.map(([mode, label]) => <button key={mode} aria-pressed={frame?.mode === mode}
          onClick={() => viewport.current?.fit(mode)}><Icon name={mode === "top" ? "top" : "isometric"} />{label}</button>)}
      </div>
      <div className={css.zoom}>
        <button aria-label="Oddal" onClick={() => viewport.current?.zoomBy(1 / step)}><Icon name="minus" /></button>
        <button aria-label="Dopasuj widok" title="Dopasuj widok" onClick={() => viewport.current?.fit()}>{frame?.zoom ?? 100}%</button>
        <button aria-label="Przybliż" onClick={() => viewport.current?.zoomBy(step)}><Icon name="plus" /></button>
      </div>
      {manual && <input className={css.url} aria-label="Skopiuj zaznaczony link" readOnly value={manual}
        autoFocus onFocus={e => e.target.select()} onClick={e => e.currentTarget.select()} />}
    </div>
    <footer>
      <div className={css.readout}>
        <strong><Icon name="move" />Przeciągnij bowl</strong>
        <output>X {pose.x.toFixed(2)} m <span/> Z {pose.z.toFixed(2)} m</output>
      </div>
      <div className={css.turn}>
        <button onClick={() => update({ ...pose, r: pose.r - 1 })} aria-label="Obróć w lewo o stopień"><Icon name="rotate" /></button>
        <label>Obrót <output>{pose.r.toFixed(1)}°</output>
          <input type="range" min={-180} max={180} step={.1} value={pose.r} aria-label="Obrót Alamosy"
            aria-valuetext={`${pose.r}°`} onChange={e => update({ ...pose, r: e.target.valueAsNumber })} />
        </label>
        <button onClick={() => update({ ...pose, r: pose.r + 1 })} aria-label="Obróć w prawo o stopień"><Icon name="rotate" /></button>
      </div>
      <p>Shift + przeciągnięcie obraca bowl.<br />Przeciągnij tło, żeby zmienić widok.</p>
    </footer>
  </main>;
}
