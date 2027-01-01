import type { DetailsSectionKey } from "@/data/detailsContent";
import type { DocumentFile } from "./finder/files";

export type Box = { x: number; y: number; width: number; height: number };
export type AppItem = Box & {
  id: string;
  label: string;
  folder?: string;
  file?: DocumentFile;
  app?: string;
  section?: DetailsSectionKey;
  href?: string;
};
