"use client";

import { memo, type ReactNode, type RefObject } from "react";
import type { Group } from "three";
import { RevealSection } from "./CurlRevealBlock";
import { DetailsText } from "./DetailsText";
import { DetailsLink, type ProjectLinkPreview } from "./DetailsLink";
import { CONFIG, FONTS } from "@/config/constants";
import type { ThemeRole } from "@/context/ThemeContext";
import type { DetailsSectionKey } from "@/data/detailsContent";
import { headingLines } from "@/lib/detailsLayout";

export interface DetailsSectionItem {
    text: string;
    href?: string;
    preview?: ProjectLinkPreview;
}

interface DetailsSectionProps {
    heading: string;
    section?: DetailsSectionKey;
    items?: readonly DetailsSectionItem[];
    children?: ReactNode;
    headingX: number;
    headingY: number;
    bodyX: number;
    columnWidth?: number;
    bodyY: number;
    bodyAnchorX: "left" | "right";
    direction: "leftToRight" | "rightToLeft";
    headingFontSize: number;
    bodyFontSize: number;
    bodyLineHeight: number;
    pxTo3DWidth: number;
    startTrigger: boolean;
    staggerStep: number;
    headingGroupRef?: RefObject<Group | null>;
    quietCopy?: boolean;
}

export const DetailsSection = memo(function DetailsSection({
    heading,
    section,
    items,
    children,
    headingX,
    headingY,
    bodyX,
    columnWidth,
    bodyY,
    bodyAnchorX,
    direction,
    headingFontSize,
    bodyFontSize,
    bodyLineHeight,
    pxTo3DWidth,
    startTrigger,
    staggerStep,
    headingGroupRef,
    quietCopy,
}: DetailsSectionProps) {

    return (
        <RevealSection active={startTrigger}>
            <group ref={headingGroupRef}>
                {headingLines(heading).map((line, index) => (
                    <DetailsText
                        key={`${heading}-${index}`}
                        text={line}
                        section={index === 0 ? section : undefined}
                        continuation={section && index > 0 ? true : undefined}
                        position={[
                            headingX,
                            headingY -
                                index *
                                    headingFontSize *
                                    CONFIG.detailsLayout.HEADING_LINE_HEIGHT_MULT,
                            0,
                        ]}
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
                        direction={direction}
                        lineHeight={1}
                        letterSpacing={CONFIG.detailsLayout.LETTER_SPACING}
                    />
                ))}
            </group>

            {children && <group position={[bodyX, bodyY, 0]}>{children}</group>}
            {items?.map((item, index) => {
                if (!item.text) return null;
                const position: [number, number, number] = [
                    bodyX + (columnWidth && index % 2 ? columnWidth : 0),
                    bodyY - (columnWidth ? Math.floor(index / 2) : index) * bodyLineHeight,
                    0,
                ];
                const role: ThemeRole = item.href ? "bg" : "textBody";
                const blockRole: ThemeRole = item.href
                    ? "textPrimary"
                    : "textBody";
                const shared = {
                    text: item.text,
                    position,
                    anchorX: bodyAnchorX,
                    anchorY: "top" as const,
                    calculatedFontSize: bodyFontSize,
                    pixelFontSize: bodyFontSize / pxTo3DWidth,
                    font: FONTS.karlaLight,
                    fontWeightClass: "font-light" as const,
                    role,
                    blockRole,
                    startTrigger,
                    delay: CONFIG.detailsTimings.BODY_DELAY + index * staggerStep,
                    direction,
                    lineHeight: 1,
                    letterSpacing: CONFIG.detailsLayout.LETTER_SPACING,
                };

                return item.href ? (
                    <DetailsLink
                        key={`${heading}-${index}`}
                        href={item.href}
                        preview={item.preview}
                        rowPitchEm={bodyLineHeight / bodyFontSize}
                        duration={quietCopy ? CONFIG.projectGallery.ROW_WIPE : undefined}
                        {...shared}
                    />
                ) : (
                    <DetailsText key={`${heading}-${index}`} quiet={quietCopy} {...shared} />
                );
            })}
        </RevealSection>
    );
});
