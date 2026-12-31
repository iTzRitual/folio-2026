"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useLayoutEffect, useRef } from "react";
import WorkAudit from "@/components/WorkAudit";
import { WorkPreviewContext } from "@/context/WorkPreviewContext";
import { projectsData } from "@/data/content";
import { acquireRootScrollLock } from "@/lib/rootScrollLock";
import Home from "../../page";

const listPath = "/lab/work";

export function WorkPreview({ initialSlug }: { initialSlug?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const modal = useRef<HTMLDialogElement>(null);
  const from = useRef<HTMLElement | null>(null);
  const index = projectsData.findIndex(item => pathname === listPath + "/" + item.slug);
  const project = projectsData[index];
  const reading = !!project;

  const open = useCallback((slug: string) => {
    from.current = document.querySelector<HTMLElement>(`[data-featured-project="${slug}"]`);
    window.history.pushState(null, "", listPath + "/" + slug);
  }, []);

  function close() {
    if (initialSlug) router.replace(listPath + "#projects");
    else window.history.back();
  }

  function next() {
    const nextWork = projectsData[(index + 1) % projectsData.length];
    window.history.replaceState(null, "", listPath + "/" + nextWork.slug);
  }

  useLayoutEffect(() => {
    const dialog = modal.current;
    if (!reading || !dialog) return;
    const lease = acquireRootScrollLock(window.scrollY, { preventNativeScroll: true });
    dialog.showModal();
    return () => {
      dialog.close();
      lease.release();
      const target = from.current;
      if (target?.isConnected) target.focus({ preventScroll: true });
    };
  }, [reading]);

  useLayoutEffect(() => {
    if (!project) return;
    const before = document.title;
    document.title = project.title + " · Natan Mokrzycki";
    return () => { document.title = before; };
  }, [project]);

  const page = project && <WorkAudit key={project.slug} project={project} onClose={close} onNext={next} />;
  return <>
    {!initialSlug && <WorkPreviewContext.Provider value={open}><Home /></WorkPreviewContext.Provider>}
    <dialog ref={modal} aria-label={project?.title} data-lenis-prevent=""
      onCancel={event => { event.preventDefault(); close(); }}
      style={{ inset: 0, width: "100%", height: "100%", maxWidth: "none", maxHeight: "none", padding: 0, border: 0 }}>
      {page}
    </dialog>
  </>;
}
