import Link from "next/link";
import { useEffect, useLayoutEffect, useReducer, useRef, useState, type PointerEvent } from "react";
import { PARK_BUILDER as config } from "@/config/parkBuilder";
import { emptyPlan, encode, measure, palette, type Piece } from "@/lib/skate/blueprint";
import { editorState, initialState } from "./editorState";
import { Icon, ShapeIcon } from "./Icons";
import { Inspector } from "./Inspector";
import { attachPointer } from "./pointer";
import { copySketch, Transfer } from "./Share";
import { Viewport, type Frame } from "./viewport";
import styles from "./park.module.css";

const modes = [["3d", "isometric", "3D"], ["top", "top", "Z góry"], ["side", "side", "Z boku"]] as const;
const initialFrame: Frame = { zoom: 100, mode: "3d", scale: 20, yaw: config.view.yaw };

export default function Editor() {
  const [state, send] = useReducer(editorState, undefined, initialState);
  const { edits: { plan, past, future }, selected, tool, list } = state;
  const item = plan.items.find(entry => entry.id === selected);
  const full = plan.items.length >= config.limit;
  const [grid, setGrid] = useState(true);
  const [upper, setUpper] = useState(true);
  const [snap, setSnap] = useState(true);
  const [failure, setFailure] = useState(false);
  const [frame, setFrame] = useState(initialFrame);
  const [message, setMessage] = useState("");
  const [transfer, setTransfer] = useState<string | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  const lastSaved = useRef(plan);
  const timeout = useRef(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLCanvasElement>(null);
  const editor = useRef<Viewport | null>(null);
  const pointer = useRef<ReturnType<typeof attachPointer> | null>(null);
  const drag = useRef<{ x: number; y: number; active: boolean } | null>(null);

  function toast(text: string) {
    clearTimeout(timeout.current);
    setMessage(text);
    timeout.current = window.setTimeout(() => setMessage(""), 2600);
  }

  useLayoutEffect(() => {
    let view: Viewport;
    try {
      view = new Viewport(canvas.current!, labels.current!, next =>
        setFrame(prev => prev.mode === next.mode && prev.yaw === next.yaw && prev.scale === next.scale ? prev : next));
    } catch (error) {
      console.error(error);
      queueMicrotask(() => setFailure(true));
      return;
    }
    const input = attachPointer(view, {
      place: item => send({ type: "add", item }),
      move: item => send({ type: "move", item }),
      select: id => send({ type: "select", id }),
    });
    editor.current = view;
    pointer.current = input;
    return () => {
      input.destroy();
      view.destroy();
      editor.current = pointer.current = null;
      clearTimeout(timeout.current);
    };
  }, []);

  useLayoutEffect(() => {
    editor.current?.set(plan, selected, grid, upper);
    pointer.current?.set(tool, snap);
  }, [plan, selected, grid, tool, snap, upper]);

  useEffect(() => {
    if (lastSaved.current === plan) return;
    try {
      localStorage.setItem(config.storage, encode(plan));
      lastSaved.current = plan;
      queueMicrotask(() => setUnsaved(false));
    } catch { queueMicrotask(() => setUnsaved(true)); }
  }, [plan]);

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (transfer !== null || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      const cmd = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (cmd && (k === "z" || k === "y")) send({ type: "history", redo: k === "y" || e.shiftKey });
      else if (cmd && k === "d" && item) send({ type: "duplicate" });
      else if (cmd) return;
      else if (k === "escape") {
        pointer.current?.cancel();
        send({ type: "select", id: null });
      } else if (k === "f") {
        if (item) editor.current?.locate(item);
        else editor.current?.fit();
      } else if (k === "enter" && tool && canvas.current && e.target === canvas.current) {
        const rect = canvas.current.getBoundingClientRect();
        pointer.current?.dragFromMenu(tool, rect.left + rect.width / 2, rect.top + rect.height / 2, true);
      } else if (!item) return;
      else if (k === "delete" || k === "backspace") send({ type: "delete" });
      else if (k === "r" && item.type !== "note") send({ type: "edit", update: { rotation: (item.rotation + (e.shiftKey ? -90 : 90)) % 360 } });
      else if (["arrowup", "arrowdown", "arrowright", "arrowleft"].includes(k)) {
        const field = k === "arrowleft" || k === "arrowright" ? "x" : frame.mode === "side" || e.altKey ? "lift" : "z";
        const sign = k === "arrowleft" || k === (field === "lift" ? "arrowdown" : "arrowup") ? -1 : 1;
        const value = measure(field, item[field] + sign * (e.shiftKey ? 1 : snap ? config.snap : .05));
        send({ type: "edit", update: { [field]: value } });
      } else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [transfer, tool, item, frame.mode, snap]);

  function dragPiece(e: PointerEvent<HTMLButtonElement>, type: Piece, release: boolean) {
    const start = drag.current;
    if (!start) return;
    if (Math.hypot(start.x - e.clientX, start.y - e.clientY) > 5) start.active = true;
    if (start.active) pointer.current?.dragFromMenu(type, e.clientX, e.clientY, release);
  }

  async function copy() {
    const data = encode(plan);
    if (await copySketch(data)) toast("Skopiowano JSON. Możesz go wkleić do czatu.");
    else setTransfer(data);
  }

  async function png() {
    if (!editor.current) return;
    try { await editor.current.png(); toast("Zapisano widok z opisami jako PNG."); }
    catch { toast("Nie udało się zapisać obrazu. Spróbuj ponownie."); }
  }

  const scale = frame.scale > 50 ? 1 : frame.scale > 14 ? 3 : 5;
  return <main className={styles.app} lang="pl">
    <header className={styles.header}>
      <div className={styles.brand}>
        <svg width="35" height="32" fill="none" viewBox="0 0 35 32" aria-hidden="true">
          <path fill="#dfff4f" d="M1 22C13 22 17 10 17 4l16 5v15l-16 5Z" />
          <path d="M1 22c14 0 23-5 24-16M17 29c13-4 15-12 16-20" stroke="#181a1d" strokeWidth="2" />
        </svg>
        <h1>Park Builder</h1>
      </div>
      <div className={styles.title}>
        <input aria-label="Nazwa szkicu" placeholder="Nazwa szkicu" maxLength={config.titleLength} value={plan.title}
          onChange={e => send({ type: "plan", update: { title: e.target.value }, group: "title" })}
          onBlur={() => send({ type: "end" })} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }} />
        <span>{unsaved ? "Brak zapisu lokalnego" : <><Icon name="check" size={13} /> Zapis lokalny</>}</span>
      </div>
      <div className={styles.history}>
        <button aria-label="Cofnij" title="Cofnij (⌘Z)" disabled={!past.length} onClick={() => send({ type: "history", redo: false })}><Icon name="undo" /></button>
        <button aria-label="Ponów" title="Ponów (⇧⌘Z)" disabled={!future.length} onClick={() => send({ type: "history", redo: true })}><Icon name="redo" /></button>
      </div>
      <div className={styles.actions}>
        <button aria-label="Wczytaj JSON" title="Wczytaj JSON" onClick={() => setTransfer("")}><Icon name="import" /><span>Wczytaj</span></button>
        <button disabled={failure} aria-label="Zapisz PNG" title="Zapisz PNG" onClick={png}><Icon name="camera" /><span>Zapisz PNG</span></button>
        <button className={styles.cta} aria-label="Kopiuj JSON" title="Skopiuj do czatu" onClick={copy}><Icon name="copy" /><span>Kopiuj JSON</span></button>
      </div>
    </header>
    <aside className={styles.sidebar}>
      <div className={styles.tabs}>
        <button aria-pressed={!list} onClick={() => send({ type: "choose", tool: null })}>Elementy</button>
        <button aria-pressed={list} onClick={() => send({ type: "list" })}>Mój szkic <b>{plan.items.length}</b></button>
      </div>
      <div className={styles.scroll} key={list ? selected ?? "list" : "palette"}>
        {!list ? <>
          <Link className={styles.alamosa} href="/park-builder/alamosa"><Icon name="move" />Ustaw Alamosę<Icon name="arrow" /></Link>
          <div className={styles.palette}>
            {palette.map(type => <button key={type} disabled={full || failure} aria-pressed={tool === type}
              onPointerDown={e => {
                if (e.button !== 0 || !e.isPrimary) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { x: e.clientX, y: e.clientY, active: false };
              }}
              onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) dragPiece(e, type, false); }}
              onPointerUp={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) dragPiece(e, type, true); }}
              onPointerCancel={() => { drag.current = null; pointer.current?.cancel(); }}
              onClick={e => {
                if (!drag.current?.active || !e.detail) {
                  send({ type: "choose", tool: tool === type ? null : type });
                  if (!e.detail) canvas.current?.focus();
                }
                drag.current = null;
              }}>
              <ShapeIcon type={type} />{config.items[type].name}
            </button>)}
          </div>
          <p className={styles.help}>{full ? "Szkic ma już 64 elementy." : "Przeciągnij element na plan lub wybierz go i kliknij miejsce na scenie."}</p>
        </> : <>
          {item && <Inspector key={item.id} item={item} send={send} atLimit={full}
            focus={() => editor.current?.locate(item)} elevation={() => editor.current?.elevation(item) ?? item.lift} />}
          <div className={styles.layers}>
            {plan.items.length === 0 && <p>Dodaj pierwszy element lub zaznacz miejsce pinezką.</p>}
            {plan.items.map(entry => <button key={entry.id} aria-pressed={item === entry}
              onClick={() => send({ type: "select", id: entry.id })} onDoubleClick={() => editor.current?.locate(entry)}>
              <b>{String(entry.id).padStart(2, "0")}</b>
              <span>{entry.note || config.items[entry.type].name}</span><Icon name="arrow" size={14} />
            </button>)}
            <button onClick={() => send({ type: "choose", tool: null })}><Icon name="plus" />Dodaj element</button>
          </div>
        </>}
      </div>
      <div className={styles.base}>
        <Icon name="layer" size={17} />
        <select value={plan.base} aria-label="Podkład" onChange={e => send({ type: "plan", update: { base: e.target.value === "klodzko" ? "klodzko" : "slab" } })}>
          <option value="klodzko">Kłodzko</option><option value="slab">Pusta płyta</option>
        </select>
        <Icon name="down" size={14} />
        <button aria-label="Wyczyść szkic" title="Wyczyść szkic" disabled={!plan.items.length && plan.base === emptyPlan.base && plan.title === emptyPlan.title}
          onClick={() => { send({ type: "reset" }); toast("Wyczyszczono szkic. Możesz cofnąć tę zmianę."); }}><Icon name="delete" size={16} /></button>
      </div>
    </aside>
    <section className={styles.viewport} aria-label="Scena">
      <canvas ref={canvas} tabIndex={0} aria-label="Edytor skateparku" />
      <canvas ref={labels} aria-hidden="true" />
      <div className={styles.toolbar}>
        <div className={styles.controls}>
          {modes.map(([mode, icon, name]) => <button key={mode} aria-pressed={frame.mode === mode}
            onClick={() => editor.current?.fit(mode)}><Icon name={icon} size={16} />{name}</button>)}
        </div>
        <div className={styles.controls}>
          {plan.base === "klodzko" && <button aria-label="Piętro" title={upper ? "Ukryj piętro" : "Pokaż piętro"} aria-pressed={upper}
            onClick={() => setUpper(v => !v)}><Icon name="layer" size={16} /><span>Piętro</span></button>}
          <button aria-label="Siatka" title="Siatka" aria-pressed={grid} onClick={() => setGrid(v => !v)}><Icon name="grid" size={16} /></button>
          <button aria-label="Przyciągaj co 25 cm" title="Przyciągaj co 25 cm" aria-pressed={snap} onClick={() => setSnap(v => !v)}>
            <Icon name="snap" size={16} /><span>0,25 m</span>
          </button>
        </div>
      </div>
      {failure ? <div role="alert" className={styles.banner}>Przeglądarka nie uruchomiła WebGL. Spróbuj odświeżyć kartę.</div>
        : tool && <div className={styles.banner}>{config.items[tool].name} · Wskaż miejsce
          <button onClick={() => send({ type: "choose", tool: null })} aria-label="Anuluj"><Icon name="close" /></button>
        </div>}
      <div className={styles.scale}><i style={{ width: frame.scale * scale }} />{scale} m</div>
      <div className={styles.guide}>
        <Icon name={item ? "move" : "mouse"} size={15} />
        {item ? frame.mode === "side" ? "Przeciągnij w górę lub w dół, żeby zmienić wysokość" : "Przeciągnij, żeby przesunąć · Alt + przeciągnięcie zmienia wysokość"
          : frame.mode === "3d" ? "Obrót lewym · Przesuwanie prawym · Zoom kółkiem" : "Przeciągnij tło, żeby przesunąć widok"}
      </div>
      <div className={styles.zoom}>
        <button title="Dopasuj widok" aria-label="Dopasuj widok" onClick={() => editor.current?.fit()}><Icon name="focus" /></button>
        <button title="Oddal" aria-label="Oddal" disabled={frame.zoom <= config.zoom.min * 100} onClick={() => editor.current?.zoomBy(1 / config.zoom.step)}><Icon name="minus" /></button>
        <span>{frame.zoom}%</span>
        <button title="Przybliż" aria-label="Przybliż" disabled={frame.zoom >= config.zoom.max * 100} onClick={() => editor.current?.zoomBy(config.zoom.step)}><Icon name="plus" /></button>
      </div>
    </section>
    <div role="status" className={styles.toast}>{message}</div>
    {transfer !== null && <Transfer source={transfer} close={() => setTransfer(null)} load={plan => {
      send({ type: "plan", update: plan });
      requestAnimationFrame(() => editor.current?.fit());
      toast("Wczytano szkic.");
    }} />}
  </main>;
}
