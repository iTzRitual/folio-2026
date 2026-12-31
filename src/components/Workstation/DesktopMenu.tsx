import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { DesktopFocus, MenuName } from "@/lib/desktopFocus";
import { getToolbarMenuItems, type ToolbarRenderer } from "@/lib/virtualDesktop";

type Props = {
  name: MenuName;
  toolbar: ToolbarRenderer;
  focusRef: RefObject<DesktopFocus | null>;
  enabled: (id: string) => boolean;
  onSelect: (id: string) => void;
  results: boolean;
};

export function DesktopMenu({ name, toolbar, focusRef, enabled, onSelect, results }: Props) {
  const title = name === "actions" ? "Actions" : "Go";
  const apps = toolbar.layout.apps;
  const items = getToolbarMenuItems(name, apps);
  const [selected, select] = useState<number | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (selected === null) return;
    menu.current?.querySelectorAll<HTMLButtonElement>("button")[selected]?.focus({ preventScroll: true });
  }, [selected]);

  const close = () => {
    select(null);
    trigger.current?.focus({ preventScroll: true });
  };

  return <>
    <button type="button" ref={trigger} aria-haspopup="menu" aria-expanded={selected !== null}
      onFocus={() => { focusRef.current = { kind: "menu", name, item: null }; }}
      onClick={() => select(0)}
      onKeyDown={event => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        select(event.key === "ArrowUp" ? items.length - 1 : 0);
      }}>{title}</button>
    {selected !== null && <div role="menu" aria-label={title} ref={menu}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) select(null); }}
      onKeyDown={event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
        switch (event.key) {
          case "Escape": close(); break;
          case "Home": select(0); break;
          case "End": select(items.length - 1); break;
          case "ArrowUp": select((selected - 1 + items.length) % items.length); break;
          case "ArrowDown": select((selected + 1) % items.length); break;
          default: return;
        }
        event.preventDefault();
        event.stopPropagation();
      }}>
      {items.map((label, index) => {
        const id = name === "go" ? apps[index].id : label;
        const checkbox = name === "actions" && id === "Game results";
        const disabled = name === "go" && !enabled(id);
        return <button type="button" role={checkbox ? "menuitemcheckbox" : "menuitem"} key={id}
          tabIndex={-1} aria-disabled={disabled || undefined} aria-checked={checkbox ? results : undefined}
          onFocus={() => { focusRef.current = { kind: "menu", name, item: index }; }}
          onClick={() => {
            if (disabled) return;
            close();
            onSelect(id);
          }}>{label}</button>;
      })}
    </div>}
  </>;
}
