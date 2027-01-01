import { useLayoutEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { CRT_APPS } from "@/config/crtApps";
import { projectsData } from "@/data/content";
import { pageId } from "@/lib/crtApps/projectPager";
import type { DetailsSectionKey } from "@/data/detailsContent";
import type { DesktopFocus } from "@/lib/desktopFocus";
import { draftUrl, type AppSession, type CanvasApp, type Field } from "@/lib/crtApps/state";
import { musicPicks } from "@/lib/crtApps/music";
import { useFilePreview } from "./useFilePreview";
import { tiles, stackBack } from "@/lib/crtApps/tiles";
import { readerText } from "@/lib/crtApps/safari";

type Props = {
  app: CanvasApp;
  phone: boolean;
  session: AppSession;
  focusRef: RefObject<DesktopFocus | null>;
  launch: (id: string) => void;
  openSection: (section: DetailsSectionKey, keyboard: boolean) => void;
};

function StackControls({ session, focusRef }: Pick<Props, "session" | "focusRef">) {
  const [selected, select] = useState(0);
  return <div role="toolbar" aria-label="Tech stack" onKeyDown={event => {
    const direction = ["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 :
      ["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : 0;
    if (!direction && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    event.stopPropagation();
    const next = event.key === "Home" ? 0 : event.key === "End" ? tiles.length - 1 :
      (selected + direction + tiles.length) % tiles.length;
    event.currentTarget.querySelectorAll("button")[next].focus({ preventScroll: true });
  }}>
    {tiles.map(({ label }, i) => <button key={label} type="button" tabIndex={i === selected ? 0 : -1}
      data-crt-item={"tile-" + i} onClick={() => session.tools?.bounce(i)}
      onFocus={() => {
        select(i);
        focusRef.current = { kind: "app", id: "tile-" + i };
      }}>{label}</button>)}
  </div>;
}

function MailFields({ session, focusRef }: Pick<Props, "session" | "focusRef">) {
  const { mail } = session;
  const [error, setError] = useState(mail.error);
  const fields = useRef<HTMLFormElement>(null);
  const update = (field: Field, target: HTMLInputElement | HTMLTextAreaElement) => {
    session.updateField(field, target.value, target.selectionStart ?? 0, target.selectionEnd ?? 0);
    setError(mail.error);
  };
  const entry = (field: Field) => {
    const sync = (event: FormEvent<HTMLInputElement | HTMLTextAreaElement>) => update(field, event.currentTarget);
    return {
      required: true,
      name: field,
      "data-crt-item": field,
      "aria-invalid": error === field || undefined,
      "aria-label": field === "body" ? "Message" : "Subject",
      defaultValue: mail[field],
      onInput: sync,
      onSelect: sync,
      onFocus: (event: FormEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        focusRef.current = { kind: "app", id: field };
        sync(event);
      },
    };
  };
  return <form ref={fields} aria-label={"New message to " + mail.to} noValidate
    onKeyDown={event => {
      if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
      if (event.metaKey || event.ctrlKey) {
        event.preventDefault();
        event.currentTarget.requestSubmit();
      } else if (event.target instanceof HTMLInputElement) {
        event.preventDefault();
        event.currentTarget.querySelector("textarea")?.focus({ preventScroll: true });
      }
    }}
    onSubmit={event => {
      event.preventDefault();
      const invalid = session.validate();
      setError(invalid);
      if (invalid) {
        fields.current?.querySelector<HTMLElement>('[name="' + invalid + '"]')?.focus({ preventScroll: true });
        return;
      }
      const url = draftUrl(mail.subject, mail.body);
      if (url) window.location.href = url;
    }}>
    <input type="text" maxLength={CRT_APPS.mail.subjectLength} {...entry("subject")} />
    <textarea wrap="off" maxLength={CRT_APPS.mail.bodyLength} {...entry("body")} />
    <button type="submit" data-crt-item="send" onFocus={() => { focusRef.current = { kind: "app", id: "send" }; }}>
      Open draft in your mail app
    </button>
    <div role="alert">{error === "subject" ? "Enter a subject." : error === "body" ? "Enter a message." : ""}</div>
  </form>;
}

export function AppControls({ app, phone, session, focusRef, openSection, launch }: Props) {
  useFilePreview(app, session);
  const group = useRef<HTMLDivElement>(null);
  const pending = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!pending.current) return;
    group.current?.querySelector<HTMLElement>('[data-crt-item="' + pending.current + '"]')?.focus({ preventScroll: true });
    pending.current = null;
  });
  if (app === "mail") return <MailFields session={session} focusRef={focusRef} />;
  const items = session.items(app, phone);
  const preview = app === "finder" ? session.preview : null;
  const file = preview?.file;
  return <div ref={group} onKeyDown={event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (preview && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown"].includes(event.key)) {
      event.preventDefault();
      const direction = ["ArrowUp", "ArrowLeft", "PageUp"].includes(event.key) ? -1 : 1;
      if (preview.limit && ["ArrowUp", "ArrowDown"].includes(event.key)) session.scrollPreview(direction * 85);
      else session.changePreview(direction < 0 ? "prev-page" : "next-page");
      return;
    }
    if (app === "reader" && session.edition && !session.tools && !session.edition.menu && session.section === "projects" &&
        ["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const last = projectsData.length - 1;
      const next = event.key === "Home" ? 0 : event.key === "End" ? last :
        session.edition.project + (event.key === "ArrowRight" ? 1 : -1);
      pending.current = pageId(Math.max(0, Math.min(last, next)));
      session.readerAction(pending.current);
      return;
    }
    if (app === "reader" && ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(event.key)) {
      event.preventDefault();
      const wasTools = !!session.tools;
      session.turn(event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1);
      if (phone && session.edition && !session.tools && !session.edition.menu) {
        pending.current = "index";
        return;
      }
      const id = session.tools ? (phone ? stackBack.id : "tools") : "section-" + session.section;
      if (phone && wasTools !== !!session.tools) {
        pending.current = id;
        return;
      }
      group.current?.querySelector<HTMLElement>('[data-crt-item="' + id + '"]')?.focus({ preventScroll: true });
    } else if (app === "finder" && event.key === "Backspace") {
      event.preventDefault();
      group.current?.querySelector<HTMLElement>('[data-crt-item="back"]')?.click();
    }
  }}>
    {app === "music" && <>
      <h3>Top 5 Artists</h3>
      <ol>{musicPicks.artists.map(artist => <li key={artist.name}>{artist.name}</li>)}</ol>
      <h3>Top 5 Songs</h3>
      <ol>{musicPicks.songs.map(song => <li key={song.title}>{song.title} by {song.artist}</li>)}</ol>
    </>}
    {file && <div aria-live="polite">
      <h3>{file.label}</h3>
      {file.kind === "Markdown" && <>
        <h4>{file.project.title}</h4>
        <p>{file.project.role} · {file.project.year} · {file.project.stack}</p>
        <p>{file.project.lede}</p>
        {file.project.body.map(line => <p key={line}>{line}</p>)}
      </>}
      {file.kind === "PDF document" && <p>{preview?.failed ? "Preview unavailable" :
        preview?.bitmap ? "Page " + preview.page + " of " + preview.count : "Loading"}</p>}
    </div>}
    {items.map(item => {
      const props = {
        "data-crt-item": item.id,
        onFocus: () => { focusRef.current = { kind: "app", id: item.id }; },
      };
      if (item.href) return <a key={item.id} {...props} href={item.href} target="_blank" rel="noopener noreferrer">{item.label}</a>;
      const pressed = item.id === "artists" || item.id === "songs" ? item.id === session.chart
        : item.id.startsWith("key-") ? item.id === "key-" + session.edition?.skill
        : item.id === "index" ? session.edition?.menu
        : item.id === "tools" ? Boolean(session.tools)
        : item.section && item.id.startsWith("section-") ? !session.tools && item.section === session.section
        : item.folder && item.id !== "back" ? session.folder === item.folder : undefined;
      const current = session.edition && item.id === pageId(session.edition.project) ? "page" : undefined;
      return <button key={item.id} {...props} type="button" aria-pressed={pressed} aria-current={current} onClick={event => {
        const keyboard = event.currentTarget.matches(":focus-visible");
        if (app === "reader" && session.readerAction(item.id)) {
          if (keyboard && session.edition && (item.id === "project-next" || item.id === "project-prev")) {
            pending.current = pageId(session.edition.project);
          }
          return;
        }
        if (item.id === "artists" || item.id === "songs") {
          session.chart = item.id;
          session.version++;
          return;
        }
        if (preview) {
          if (keyboard) pending.current = item.id === "back" ? preview.origin : item.id;
          session.changePreview(item.id);
          if (keyboard && item.id !== "back" && !preview.controls.some(control => control.id === item.id)) {
            pending.current = "zoom";
          }
          return;
        }
        if (item.file) {
          if (app === "reader") {
            session.openFolder("documents");
            const entry = session.files.find(entry => entry.file === item.file);
            session.view(item.file, entry?.id ?? "sidebar-documents");
            launch("finder");
            return;
          }
          if (keyboard) pending.current = "back";
          session.view(item.file, item.id);
          return;
        }
        if (item.app === "finder") {
          if (keyboard) pending.current = phone ? "file-portfolio-0" : "sidebar-portfolio";
          session.openFolder("portfolio");
        } else if (item.app) launch(item.app);
        if (item.id === "tools") {
          if (phone && keyboard) pending.current = stackBack.id;
          session.showTools();
        }
        if (item.id === "read") openSection(session.section, keyboard);
        if (item.folder && item.folder !== session.folder) {
          if (keyboard && (item.id.startsWith("file-") || item.id === "back")) pending.current = "file-" + item.folder.split(":")[0] + "-0";
          session.openFolder(item.folder);
        }
        if (item.section && (session.tools || session.edition?.menu || item.section !== session.section)) {
          if (keyboard) pending.current = phone && session.edition ? "index" : "section-" + item.section;
          session.read(item.section);
        }
      }}>{item.label}</button>;
    })}
    {app === "reader" && session.tools && <StackControls session={session} focusRef={focusRef} />}
    {app === "reader" && <div aria-live="polite">
      {readerText(session.section, !!session.tools, session.edition).map(text => <p key={text}>{text}</p>)}
    </div>}
  </div>;
}
