import type { ReactNode } from "react";

export type PostVariant = "A" | "B" | "C" | "D";

export type Shot = {
  src: string;
  alt: string;
  width: number;
  height: number;
};

export type Chapter = {
  id: string;
  title: string;
  image?: Shot;
  portrait?: Shot;
  children: ReactNode;
};

export type Story = {
  slug: string;
  title: string;
  subtitle: string;
  role?: string;
  year?: string;
  link?: { label: string; href: string };
  cover: Shot;
  intro?: ReactNode;
  chapters: Chapter[];
};
