"use client";

import { useRef, useState } from "react";
import type { MeshBasicMaterial } from "three";
import { CONFIG, FONTS } from "@/config/constants";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useColorTexture } from "@/hooks/useColorTexture";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { applyCurlShader } from "@/lib/detailsCurl";
import type { DetailsLayout } from "@/lib/detailsLayout";
import { DetailsText } from "./DetailsText";
import { useCurlFade } from "./useCurlFade";

type Layout = DetailsLayout["experience"];
const timing = CONFIG.detailsTimings;
const delay = (order: number) => timing.BODY_DELAY + order * timing.BODY_STAGGER_STEP;

export function CompanyMark({ mark, ready }: { mark: Layout["marks"][number]; ready: boolean }) {
    const { pxTo3DWidth: unit, pxTo3DHeight: vertical } = useHeroLayout();
    const map = useColorTexture(mark.logo);
    const material = useRef<MeshBasicMaterial>(null);
    const elapsed = useRef(0);
    const reduced = usePrefersReducedMotion();
    const { groupRef } = useCurlFade((visible, delta) => {
        if (!material.current || !ready || material.current.opacity === 1) return;
        if (!elapsed.current && visible < CONFIG.detailsReveal.MIN_VISIBLE_OPACITY) return;
        elapsed.current += Math.min(delta, CONFIG.detailsReveal.MAX_FRAME_DELTA);
        const progress = (elapsed.current - delay(mark.order)) / CONFIG.copy.DURATION;
        material.current.opacity = reduced ? 1 : Math.max(0, Math.min(1, progress));
    });

    return (
        <group ref={groupRef} position={[mark.x * unit, -mark.y * vertical, 0]}>
            <mesh position={[mark.size * unit / 2, -mark.size * vertical / 2, 0]}>
                <planeGeometry args={[mark.size * unit, mark.size * vertical, 1, CONFIG.detailsCurl.GLYPH_DETAIL]} />
                <meshBasicMaterial
                    ref={material}
                    map={map}
                    toneMapped={false}
                    transparent
                    opacity={0}
                    depthWrite={false}
                    onBeforeCompile={applyCurlShader}
                />
            </mesh>
        </group>
    );
}

export function Experience({ layout, ready }: { layout: Layout; ready: boolean }) {
    const { pxTo3DWidth: unit, pxTo3DHeight: vertical } = useHeroLayout();
    const [active, setActive] = useState<string>();

    return (
        <>
            {layout.marks.map(mark => <CompanyMark key={mark.logo} mark={mark} ready={ready} />)}
            {layout.runs.map((run, index) => {
                const year = run.year;
                const role = active && year
                    ? active === year ? "textPrimary" : "textHint"
                    : run.role;
                return (
                    <DetailsText
                        key={index}
                        text={run.text}
                        position={[run.x * unit, -run.y * vertical, 0]}
                        anchorX={run.right ? "right" : "left"}
                        anchorY="top"
                        calculatedFontSize={run.size * unit}
                        pixelFontSize={run.size}
                        font={FONTS.karlaLight}
                        fontWeightClass="font-light"
                        role={role}
                        startTrigger={ready}
                        delay={delay(run.order)}
                        letterSpacing={run.tracking}
                        htmlLetterSpacingOffset={0}
                        onHover={year ? over => setActive(over ? year : undefined) : undefined}
                    />
                );
            })}
        </>
    );
}
