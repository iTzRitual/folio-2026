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
  mesh: number;
  vertical?: boolean;
};

export type ReaderView = {
  joined: boolean;
  wash: number;
  progress: number;
  fold: { value: number };
  mark: DOMRect | null;
  actions: Map<string, HTMLElement>;
  prepare: Scene | null;
  pointer: { x: number; y: number } | null;
};

export type ProjectPost = {
  reader: ReaderView;
  setLayout?: (layout: DetailsLayout) => void;
  index: number;
  active: () => boolean;
  covered: () => boolean;
  play: (index: number) => boolean;
  enter: (index: number, keyboard: boolean) => void;
  href: string;
  hrefFor: (index: number) => string | undefined;
  Surface: ComponentType<ProjectSurfaceProps>;
};

export const ProjectPostContext = createContext<ProjectPost | null>(null);
export const useProjectPost = () => useContext(ProjectPostContext);

export function projectLink(post: ProjectPost | null, index: number, href: string) {
  const storyHref = post?.hrefFor(index);
  if (!post || !storyHref) return { href, target: "_blank", rel: "noopener noreferrer" };
  return {
    href: storyHref,
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      if (event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      post.enter(index, event.detail === 0);
    },
  };
}
