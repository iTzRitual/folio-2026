import type { NotesProps } from "../Composition/types";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { mobileComposition } from "@/lib/mobileComposition";
import { Caustic, LightField } from "../LightField";
import { revealFragment } from "./shaders";
import { Threshold } from "./Threshold";

export default function Doorway(props: NotesProps) {
  const { passage, device } = useFolioStudy() ?? {};
  const { size } = useHeroLayout();
  const page = mobileComposition(size.width, size.height, device);
  const compact = !!device && page.compact;
  const stacked = device?.variant === "pick" && (compact || page.tablet);
  if (!passage) return null;
  return (
    <>
      {compact ? <Caustic {...props} /> : <LightField {...props} fragment={revealFragment} passage={passage} />}
      <Threshold {...props} passage={passage} compact={compact} stacked={stacked} />
    </>
  );
}
