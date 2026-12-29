"use client";

import { memo, Suspense, type RefObject } from "react";
import type { Group } from "three";
import { RevealSection } from "./CurlRevealBlock";
import { DetailsText } from "./DetailsText";
import { AnimatedRevealImage } from "./AnimatedRevealImage";
import { CONFIG, FONTS } from "@/config/constants";
import { bioImage } from "@/data/content";

interface BioSectionProps {
    groupRef: RefObject<Group | null>;
    heading: string;
    lines: readonly string[];
    showImage: boolean;
    imageX: number;
    imageY: number;
    headingX: number;
    headingY: number;
    textY: number;
    imageWidth: number;
    imageHeight: number;
    textX: number;
    headingFontSize: number;
    bodyFontSize: number;
    bodyLineHeight: number;
    pxTo3DWidth: number;
    startTrigger: boolean;
    quietCopy?: boolean;
}

export const BioSection = memo(function BioSection({
    groupRef,
    heading,
    lines,
    showImage,
    imageX,
    imageY,
    headingX,
    headingY,
    textY,
    imageWidth,
    imageHeight,
    textX,
    headingFontSize,
    bodyFontSize,
    bodyLineHeight,
    pxTo3DWidth,
    startTrigger,
    quietCopy,
}: BioSectionProps) {
    return (
        <RevealSection active={startTrigger}><group ref={groupRef}>
            <DetailsText
                text={heading}
                position={[headingX, headingY, 0]}
                anchorX="left"
                anchorY="top"
                calculatedFontSize={headingFontSize}
                pixelFontSize={headingFontSize / pxTo3DWidth}
                font={FONTS.karlaLight}
                fontWeightClass="font-light"
                role="textPrimary"
                startTrigger={startTrigger}
                duration={quietCopy ? CONFIG.projectGallery.HEADING_WIPE : undefined}
                delay={CONFIG.detailsTimings.HEADING_DELAY}
                direction="leftToRight"
                lineHeight={1}
                letterSpacing={CONFIG.detailsLayout.LETTER_SPACING}
            />

            {showImage && <Suspense fallback={null}>
                <AnimatedRevealImage
                    src={bioImage.src}
                    width={imageWidth}
                    height={imageHeight}
                    position={[imageX, imageY, 0]}
                    cornerRadius={
                        CONFIG.detailsLayout.BIO_REVEAL_BLOCK_RADIUS_PX *
                        pxTo3DWidth
                    }
                    delay={CONFIG.detailsTimings.BODY_DELAY}
                    stagger={CONFIG.detailsTimings.BODY_STAGGER_STEP}
                    startTrigger={startTrigger}
                />
            </Suspense>}

            {lines.map((line, index) =>
                line === "" ? null : (
                    <DetailsText
                        key={index}
                        quiet={quietCopy}
                        text={line}
                        position={[textX, textY - index * bodyLineHeight, 0]}
                        anchorX="left"
                        anchorY="top"
                        calculatedFontSize={bodyFontSize}
                        pixelFontSize={bodyFontSize / pxTo3DWidth}
                        font={FONTS.karlaLight}
                        fontWeightClass="font-light"
                        role="textBody"
                        startTrigger={startTrigger}
                        delay={
                            CONFIG.detailsTimings.BODY_DELAY +
                            index * CONFIG.detailsTimings.BODY_STAGGER_STEP
                        }
                        direction="leftToRight"
                        lineHeight={1}
                        letterSpacing={CONFIG.detailsLayout.LETTER_SPACING}
                    />
                ),
            )}
        </group></RevealSection>
    );
});
