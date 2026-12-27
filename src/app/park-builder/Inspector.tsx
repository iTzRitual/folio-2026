import { useState, type Dispatch } from "react";
import { PARK_BUILDER as config } from "@/config/parkBuilder";
import { adjustable, fields, isDeck, measure, type Field, type Item } from "@/lib/skate/blueprint";
import type { Action } from "./editorState";
import { Icon } from "./Icons";
import styles from "./park.module.css";

const labels = { width: "Szerokość", depth: "Długość", height: "Wysokość", x: "X", z: "Z", lift: "Poziom Y", rotation: "Obrót" };

function FieldInput({ item, name, send }: { item: Item; name: Field; send: Dispatch<Action> }) {
  const [value, setValue] = useState<string | null>(null);
  const label = name === "height" && isDeck(item.type) ? "Grubość" : name === "depth" && item.type === "rail" ? "Średnica" : labels[name];
  const unit = name === "rotation" ? "°" : "m";
  return <label className={styles.number}>
    <span>{label}</span>
    <span>
      <input type="number" step={name === "rotation" ? 5 : name === "lift" ? .25 : .1}
        aria-label={label} min={fields[name][0]} max={fields[name][1]} value={value ?? item[name]}
        onFocus={e => e.currentTarget.select()}
        onChange={event => {
          const input = event.currentTarget;
          setValue(input.value);
          if (!Number.isFinite(input.valueAsNumber)) return;
          const n = measure(name, input.valueAsNumber);
          if (n !== item[name]) send({ type: "edit", update: { [name]: n }, group: name });
        }}
        onKeyDown={e => { if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur(); }}
        onBlur={() => { setValue(null); send({ type: "end" }); }} />
      <span>{unit}</span>
    </span>
  </label>;
}

export function Inspector({ item, send, focus, atLimit, elevation }: {
  item: Item; send: Dispatch<Action>; focus: () => void; atLimit: boolean; elevation: () => number;
}) {
  const deck = isDeck(item.type);
  const { type, basis } = item;
  function edit(update: Partial<Item>, group?: string) {
    send({ type: "edit", update, group });
  }
  const field = (name: Field) => adjustable(type, name) && <FieldInput name={name} item={item} send={send} key={name} />;
  return <div className={styles.inspector}>
    <div className={styles.row}>
      <strong><b>{String(item.id).padStart(2, "0")}</b>{config.items[type].name}</strong>
      <button onClick={focus} title="Pokaż z bliska" aria-label="Pokaż z bliska"><Icon name="focus" /></button>
    </div>
    <div className={styles.fields}>{field("x")}{field("z")}</div>
    <div className={styles.fields}>{field("lift")}
      <label className={styles.number}>
        <span>Poziom odniesienia</span>
        <span>
          <select aria-label="Poziom odniesienia" value={basis} onChange={e => {
            const next = e.target.value === "desk" ? "desk" : "ground";
            edit({ basis: next, lift: measure("lift", next === "desk" ? elevation() : item.lift - elevation()) });
          }}>
            <option value="desk">Biurko</option>
            <option value="ground">Teren</option>
          </select>
          <Icon name="down" size={14} />
        </span>
      </label>
    </div>
    <div className={styles.note}>{deck ? "Y wyznacza wierzch płyty." : "Y wyznacza podstawę elementu."} {basis === "desk" ? "Stały poziom od blatu." : "Podąża za terenem."}</div>
    {type !== "note" && <>
      <div className={styles.fields}>{field("width")}{field("depth")}</div>
      <div className={styles.fields}>{field("height")}{field("rotation")}
        <button aria-label="Obróć o 90°" title="Obróć o 90° (R)" onClick={() => edit({ rotation: (item.rotation + 90) % 360 })}><Icon name="rotate" /></button>
      </div>
    </>}
    <label className={styles.description}>Uwagi
      <textarea maxLength={config.noteLength} placeholder="Co ma się tu dziać?" value={item.note}
        onChange={e => edit({ note: e.target.value }, "note")} onBlur={() => send({ type: "end" })} />
    </label>
    <div className={styles.fields}>
      <button disabled={atLimit} title="Duplikuj (⌘D)" onClick={() => send({ type: "duplicate" })}><Icon name="copy" size={15} />Duplikuj</button>
      <button onClick={() => send({ type: "delete" })}><Icon name="delete" size={15} />Usuń</button>
    </div>
  </div>;
}
