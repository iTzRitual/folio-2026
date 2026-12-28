import type { NotesProps } from "../Composition/types";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { LightField } from "../LightField";
import { revealFragment } from "./shaders";
import { Threshold } from "./Threshold";

export default function Doorway(props: NotesProps) {
  const passage = useFolioStudy()?.passage;
  if (!passage) return null;
  return (
    <>
      <LightField {...props} fragment={revealFragment} passage={passage} />
      <Threshold {...props} passage={passage} />
    </>
  );
}
