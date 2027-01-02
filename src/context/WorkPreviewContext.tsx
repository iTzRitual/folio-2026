"use client";

import { createContext, useContext, type ComponentType, type MouseEvent, type RefObject } from "react";
import type { Group, Scene } from "three";
import type { DetailsLayout } from "@/lib/detailsLayout";

export type WorkVariant = "A" | "B" | "C" | "D" | "E";
export const WorkPreviewContext = createContext<WorkVariant | null>(null);
export const useWorkPreview = () => useContext(WorkPreviewContext);
export const useWorkVariant = () => useWorkPreview() ?? "D";

export type ProjectSurfaceProps = {
  group: RefObject<Group | null>;
  plates: readonly { start: number; count: number }[];
  vertical?: boolean;
};

export type ReaderView = {
  project: number;
  joined: boolean;
  arriving: boolean;
  wash: number;
  progress: number;
  fold: { value: number };
  mark: DOMRect | null;
  actions: Map<string, HTMLElement>;
  prepare: Scene | null;
};

export type ProjectPost = {
  reader: ReaderView;
  prepareEntry: () => "waiting" | "ready" | undefined;
  loaded: () => void;
  setLayout?: (layout: DetailsLayout) => void;
  index: number;
  active: () => boolean;
  covered: () => boolean;
  play: (index: number) => boolean;
  enter: (keyboard: boolean) => void;
  href: string;
  Surface: ComponentType<ProjectSurfaceProps>;
};

export const ProjectPostContext = createContext<ProjectPost | null>(null);
export const useProjectPost = () => useContext(ProjectPostContext);

export function projectLink(post: ProjectPost | null, index: number, href: string) {
  if (!post || post.index !== index) return { href, target: "_blank", rel: "noopener noreferrer" };
  return {
    href: post.href,
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      if (event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      post.enter(event.detail === 0);
    },
  };
}
