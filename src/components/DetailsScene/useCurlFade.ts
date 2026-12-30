"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { Group, Vector3 } from "three";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { mobileComposition } from "@/lib/mobileComposition";
import { caseStudyStage } from "@/lib/caseStudyStage";
import {
    curlAngle,
    curlDropOpacity,
    curlRiseOpacity,
} from "@/lib/detailsCurl";

export function useDesktopRevealStudy() {
    const study = useFolioStudy();
    const { size } = useHeroLayout();
    return (study?.Hero || study?.Film) && (study.device || !mobileComposition(size.width, size.height).compact) ? study : undefined;
}

export function useCurlFade<T extends HTMLElement = HTMLDivElement>(
    applyOpacity: (visibility: number, delta: number, position: Readonly<Vector3>) => void,
) {
    const groupRef = useRef<Group>(null);
    const twinRef = useRef<T>(null);
    const twinHiddenRef = useRef(false);
    const worldPosition = useRef(new Vector3());

    useFrame((_, delta) => {
        const group = groupRef.current;
        if (!group) return;

        group.getWorldPosition(worldPosition.current);
        const angle = curlAngle(worldPosition.current.y);
        const fade = Math.min(
            curlRiseOpacity(worldPosition.current.y),
            curlDropOpacity(worldPosition.current.y),
        );
        applyOpacity(fade, delta, worldPosition.current);

        // A case study flies the camera off the sheet, which lands these twins
        // over copy they have nothing to do with — still selectable, and in a
        // link's case still openable. Hidden rather than unmounted: the reveal
        // would rebuild the accessibility tree on every open and close.
        const hidden = angle > 0 || caseStudyStage.progress > 1e-3;
        if (hidden !== twinHiddenRef.current) {
            twinHiddenRef.current = hidden;
            const twin = twinRef.current;
            if (twin) {
                twin.style.visibility = hidden ? "hidden" : "";
                twin.style.pointerEvents = hidden ? "none" : "";
            }
        }
    });

    return { groupRef, twinRef };
}
