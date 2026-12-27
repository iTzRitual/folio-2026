import type { RefObject } from "react";
import type { Group } from "three";
import type { CvSelection } from "@/lib/cvPreview";
import type { DetailsLayout } from "@/lib/detailsLayout";
import type { ProjectDirection } from "@/lib/projectGallery";

export interface FeaturedProjectsProps {
    headingGroupRef: RefObject<Group | null>;
    direction: ProjectDirection;
    ready: boolean;
    layout: DetailsLayout;
    top: number;
    leftX: number;
    startTrigger: boolean;
}

export interface CvFilmProps {
    stage: DetailsLayout["projectStage"];
    active: number;
    selection: RefObject<CvSelection>;
    origin: RefObject<number>;
    link: RefObject<HTMLAnchorElement | null>;
    from: RefObject<HTMLAnchorElement | null>;
}

export interface GalleryFrame {
    focus: number;
    progress: number;
    index: number;
    enter: number;
    exit: number;
    visible: number;
    pointerX: number;
    pointerY: number;
    time: number;
    delta: number;
}

export interface DirectionProps {
    width: number;
    height: number;
    index: number;
    reduced: boolean;
    select: (index: number | null) => void;
    onFrame: (draw: (frame: GalleryFrame) => void) => () => void;
}

export interface StageSample {
    top: number;
    fold: number;
    exit: number;
    visible: number;
    index: number;
    progress: number;
    dt: number;
}

export type StageDriver = (sample: StageSample) => void;
