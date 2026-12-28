import type { FeaturedProjectsProps } from "@/components/ProjectDirections/types";
import { frameStudies, profileStudies } from "@/config/studyFrames";
import { scaleStudies } from "@/config/studyIndexType";
import { Projection, type PictureProps } from "../Projection";
import { ProjectList } from "../ProjectList";
import { projectLane } from "../ProjectList/layout";
import { Cleavage } from "../Projection/Cleavage";
import { Ribbon } from "../Projection/Ribbon";
import { useFrameChoice, useScaleChoice } from "./choice";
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
  return <Projection {...props} view={Picture} listing={ProjectList} type={type} />;
}
