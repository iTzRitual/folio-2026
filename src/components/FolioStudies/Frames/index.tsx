import type { FeaturedProjectsProps } from "@/components/ProjectDirections/types";
import { frameStudies, profileStudies } from "@/config/studyFrames";
import { scaleStudies } from "@/config/studyIndexType";
import { listStudies } from "@/config/studyLists";
import { Projection, type PictureProps } from "../Projection";
import { ProjectList } from "../ProjectList";
import { projectLane } from "../ProjectList/layout";
import { Cleavage } from "../Projection/Cleavage";
import { Ribbon } from "../Projection/Ribbon";
import { sequenceStudies } from "@/config/studySequence";
import { SequenceStage } from "../Sequence";
import Corner from "../Sequence/Corner";
import Cursors from "../Sequence/Cursors";
import { Rail } from "../Sequence/Rail";
import { curvedRail, railMode } from "@/config/studyRail";
import { useCoastOptions, useFrameChoice, useListChoice, useScaleChoice, useSequenceChoice, useTypeChoice } from "./choice";
import { Optical } from "./Optical";
import { useIndexType } from "./useIndexType";

function Picture(props: PictureProps) {
  const current = useFrameChoice();
  const scale = useScaleChoice();
  if (scale >= 0) {
    const column = projectLane(scaleStudies[scale].setting);
    return <Optical {...props} view="profile" glass={profileStudies[current].id} column={column} />;
  }
  const view = frameStudies[current].id;
  if (view === "cut") return <Cleavage {...props} />;
  if (view === "ribbon") return <Ribbon {...props} />;
  return <Optical {...props} view={view} />;
}

export default function Frames(props: FeaturedProjectsProps) {
  const type = useIndexType();
  const choice = useListChoice();
  const scale = useScaleChoice();
  const index = useTypeChoice();
  const sequence = sequenceStudies[useSequenceChoice()];
  const options = useCoastOptions();
  if (sequence?.id === "corner") return <Corner {...props} />;
  if (sequence?.id === "cursors") return <Cursors {...props} />;
  if (railMode(sequence?.id)) return <Rail key={sequence.id === "finite" || !curvedRail(sequence.id) ? sequence.id : "glass"} {...props} mode={sequence.id} {...options} />;
  if (sequence) return <SequenceStage key={sequence.id} {...props} mode={sequence.id} />;
  const section = scale < 0 && index < 0 ? listStudies[choice].id : undefined;
  return <Projection {...props} view={Picture} listing={ProjectList} type={type} section={section} />;
}
