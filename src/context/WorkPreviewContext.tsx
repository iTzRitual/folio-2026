"use client";

import { createContext, useContext, type MouseEvent } from "react";

type Project = { slug: string; link: string };

export const WorkPreviewContext = createContext<((slug: string) => void) | null>(null);
export const useWorkPreview = () => useContext(WorkPreviewContext);

export function projectLink(project: Project, open: ReturnType<typeof useWorkPreview>) {
  if (!open) return { href: project.link, target: "_blank", rel: "noopener noreferrer" };
  return {
    href: `/lab/work/${project.slug}`,
    onClick(event: MouseEvent<HTMLAnchorElement>) {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      open(project.slug);
    },
  };
}
