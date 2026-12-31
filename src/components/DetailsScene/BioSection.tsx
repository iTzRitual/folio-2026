"use client";

import { memo, Suspense, type RefObject } from "react";
import type { Group } from "three";
import { RevealSection } from "./CurlRevealBlock";
import { DetailsText } from "./DetailsText";
import { AnimatedRevealImage } from "./AnimatedRevealImage";
import { CONFIG, FONTS } from "@/config/constants";
import type { DetailsLayout } from "@/lib/detailsLayout";
import { bioImage } from "@/data/content";

interface BioSectionProps {
    groupRef: RefObject<Group | null>;
    heading: string;
    layout: DetailsLayout;
    left: number;
    top: number;
    pxTo3DHeight: number;
    pxTo3DWidth: number;
    startTrigger: boolean;
}

export const BioSection = memo(function BioSection({
    groupRef,
    heading,
    layout,
    left,
    top,
    pxTo3DHeight: dy,
    pxTo3DWidth: dx,
    startTrigger,
}: BioSectionProps) {
    const { lines, headingX, headingSize, headingInset, font } = layout.bio;
    const headingY = top - headingInset * dy;
    const imageY = top - (layout.bioImageY - layout.sections.bio.headingY) * dy;
    return (
        <RevealSection active={startTrigger}><group ref={groupRef}>
            <DetailsText
                section="bio"
                text={heading}
                position={[left + headingX * dx, headingY, 0]}
                anchorX="left"
                anchorY="top"
                calculatedFontSize={headingSize * dx}
                pixelFontSize={headingSize}
                font={FONTS.karlaLight}
                fontWeightClass="font-light"
                role="textPrimary"
                startTrigger={startTrigger}
                delay={CONFIG.detailsTimings.HEADING_DELAY}
                direction="leftToRight"
                lineHeight={1}
                letterSpacing={CONFIG.detailsLayout.LETTER_SPACING}
            />

            {!layout.portrait && <Suspense fallback={null}>
                <AnimatedRevealImage
                    src={bioImage.src}
                    width={layout.bioImageWidth * dx}
                    height={layout.bioImageHeight * dx}
                    position={[left, imageY, 0]}
                    cornerRadius={
                        CONFIG.detailsLayout.BIO_REVEAL_BLOCK_RADIUS_PX *
                        dx
                    }
                    delay={CONFIG.detailsTimings.BODY_DELAY}
                    stagger={CONFIG.detailsTimings.BODY_STAGGER_STEP}
                    startTrigger={startTrigger}
                />
            </Suspense>}

            {lines.map((line, index) => (
                <DetailsText
                    key={index}
                    text={line.text}
                    position={[left + line.x * dx, headingY - line.y * dy, 0]}
                    anchorX="left"
                    anchorY="top"
                    calculatedFontSize={font * dx}
                    pixelFontSize={font}
                    font={FONTS.karlaLight}
                    fontWeightClass="font-light"
                    role="textBody"
                    startTrigger={startTrigger}
                    delay={CONFIG.detailsTimings.BODY_DELAY + index * CONFIG.detailsTimings.BODY_STAGGER_STEP}
                    direction="leftToRight"
                    lineHeight={1}
                    letterSpacing={CONFIG.detailsLayout.LETTER_SPACING}
                />
            ))}
        </group></RevealSection>
    );
});
