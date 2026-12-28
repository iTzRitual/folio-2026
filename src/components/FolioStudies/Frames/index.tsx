import type { FeaturedProjectsProps } from "@/components/ProjectDirections/types";
import { frameStudies } from "@/config/studyFrames";
import { Projection, type PictureProps } from "../Projection";
import { ProjectList } from "../ProjectList";
import { Cleavage } from "../Projection/Cleavage";
import { Ribbon } from "../Projection/Ribbon";
import { useFrameChoice } from "./choice";
import { Optical } from "./Optical";
import { useIndexType } from "./useIndexType";

function Picture(props: PictureProps) {
  const view = frameStudies[useFrameChoice()].id;
  if (view === "cut") return <Cleavage {...props} />;
  if (view === "ribbon") return <Ribbon {...props} />;
  return <Optical {...props} view={view} />;
}

export default function Frames(props: FeaturedProjectsProps) {
  const type = useIndexType();
  return <Projection {...props} view={Picture} listing={ProjectList} type={type} />;
}
