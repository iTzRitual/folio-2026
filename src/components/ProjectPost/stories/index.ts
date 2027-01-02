import { folio2026 } from "./folio2026";
import { vinylCollection } from "./vinylCollection";
import { fingerboard } from "./fingerboard";
import type { Story } from "../types";

export const projectStories: readonly Story[] = [
  folio2026,
  vinylCollection,
  fingerboard,
];

export function storyBySlug(slug: string): Story | undefined {
  return projectStories.find(story => story.slug === slug);
}
