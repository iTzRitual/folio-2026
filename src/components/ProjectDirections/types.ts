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
