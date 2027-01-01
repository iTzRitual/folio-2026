import Image from "next/image";
import type { study } from "./paint";
import { files, historyApps, icons, languages, sessions, tools, type Tool, type Variant } from "./studies";
import styles from "./toolbox.module.css";

function Logo({ name }: { name: Tool }) {
  return <Image unoptimized src={icons[name]} width={42} height={42} alt="" />;
}

type Props = {
  variant: Variant;
  selection: number;
  select: (next: number) => void;
  layout: ReturnType<typeof study>;
};

export function Compact({ variant, selection, select, layout }: Props) {
  const { defaults, targets, change, caption, pressed } = layout;
  const button = (i: number) => ({
    "aria-label": targets[i].label, "aria-pressed": pressed(i), onClick: () => select(change(i)),
  });
  const project = sessions[selection];
  if (variant === "A") return <>
    <h1>Daily drivers</h1>
    <div className={styles.icons}>
      {tools.map((name, i) => <button key={name} {...button(i)}><Logo name={name} />{name}</button>)}
    </div>
    <h2>Preferred languages</h2>
    {languages.map(([name, stack], i) => <button className={styles.row} key={name} {...button(tools.length + i)}>
      <span>{name}<small>{stack}</small></span>{i === 0 && <strong>✓ Default</strong>}
    </button>)}
    <output>{caption}</output>
  </>;
  if (variant === "B") return <>
    <h1>Open with</h1>
    <div className={styles.segment}><button {...button(0)}>Original</button><button {...button(1)}>Today</button></div>
    {files.map((file, i) => <button className={styles.row} key={file.name} {...button(i + 2)}>
      <Logo name={file.app} />
      <span>{file.name}<small>{file.stack}</small></span>
      <b><Logo name={defaults[i]} />{defaults[i]}</b>
    </button>)}
  </>;
  return <>
    <h1>Recently visited</h1>
    <div className={styles.sites}>
      {sessions.map(({ name, preview }, i) => <button key={name} {...button(i)}>
        <Image unoptimized src={preview} width={176} height={99} alt="" />{name}
      </button>)}
    </div>
    <div className={styles.row}><Logo name={project.app} /><span>{project.app}<small>{project.stack}</small></span></div>
    <h2>Browsing history</h2>
    <div aria-live="polite">
      {project.history.map((line, i) => <div key={line} className={styles.row}>
        <Logo name={historyApps[i]} /><span>{historyApps[i]}<small>{line}</small></span>
      </div>)}
    </div>
  </>;
}
