import { mobileComposition, projectReel } from "./mobileComposition";
import { CONFIG } from "@/config/constants";
import {
    projectsData,
    achievementsData,
    skillsData,
    bioVariants,
    DEFAULT_BIO_VARIANT,
    type BioVariant,
} from "@/data/content";
import {
    DETAILS_SECTION_CONTENT,
    DETAILS_SECTION_HEADINGS,
    WIDE_STACKED_SECTION_KEYS,
    type DetailsListSectionKey,
    type DetailsSectionKey,
} from "@/data/detailsContent";
import { calculateHeroSafeZone } from "./heroSafeZone";
import { measureTextWidth, wrapParagraphs, wrapText } from "./textMetrics";
export type DetailsColumn = "left" | "right";

export interface DetailsSectionOffsets {
    headingY: number;
    bodyY: number;
    bottomY: number;
}

export interface DetailsLayout {
    headingFontSize: number;
    bodyFontSize: number;
    bodyLineHeight: number;
    projectLineHeight: number;
    bodyTopOffset: number;
    bodyColumnOffset: number;
    bodyMaxWidth: number;
    bioLines: string[];
    bioImageWidth: number;
    bioImageHeight: number;
    bioImageXOffset: number;
    bioImageY: number;
    bioTextOffset: number;
    bioTextMaxWidth: number;
    modelGapCenterPx: number;
    modelAnchorY: number;
    sectionLines: Record<DetailsListSectionKey, string[]>;
    achievementRows: { text: string; href: string }[];
    sections: Record<DetailsSectionKey, DetailsSectionOffsets>;
    contentHeight: number;
    usableHeight: number;
    overflow: number;
}

interface DetailsLayoutInput {
    viewportWidth: number;
    viewportHeight: number;
    bioVariant?: BioVariant;
    fontsReady?: boolean;
}

export function headingLines(heading: string): string[] {
    return heading.split("\n");
}

export function headingBlockHeight(
    heading: string,
    headingFontSize: number,
): number {
    const lines = headingLines(heading).length;
    return (
        headingFontSize *
        (1 +
            (lines - 1) * CONFIG.detailsLayout.HEADING_LINE_HEIGHT_MULT)
    );
}

function mobileDetailsLayout(width: number, height: number, bio: BioVariant, ready: boolean): DetailsLayout {
    const reel = projectReel(width, height);
    const { content, heading, sheetTop } = reel;
    const body = Math.max(16, Math.min(22, content * .05));
    const pitch = body * 1.4;
    const spacing = CONFIG.detailsLayout.LETTER_SPACING;
    const linesFor = (key: "experience" | "courses" | "education") =>
        wrapParagraphs(DETAILS_SECTION_CONTENT[key].wideLines, content * .98, body, spacing, ready);
    const achievementRows = achievementsData.flatMap(item =>
        wrapText(item.name, content - body * 3.3, body, spacing, ready).map(text => ({ text, href: item.link })));
    const sectionLines = {
        experience: linesFor("experience"),
        skills: [...skillsData],
        projects: projectsData.map(item => item.title),
        achievements: achievementRows.map(row => row.text),
        education: linesFor("education"),
        courses: linesFor("courses"),
    };
    const sections = {} as Record<DetailsSectionKey, DetailsSectionOffsets>;
    const gap = Math.min(height * .125, 125);
    let y = 0;
    const place = (key: DetailsListSectionKey, count = sectionLines[key].length, line = pitch) => {
        const bodyY = y + heading * (DETAILS_SECTION_HEADINGS[key].includes("\n") ? 2.8 : 1.65);
        const bottomY = bodyY + count * line;
        sections[key] = { headingY: y, bodyY, bottomY };
        y = bottomY + gap;
    };
    place("experience");
    const modelAnchorY = y + Math.min(content, height * .6) * .22;
    y += Math.min(content, height * .6) * .44 + gap * .5;
    place("skills", Math.ceil(skillsData.length / 2));
    sections.projects = {
        headingY: y,
        bodyY: y + reel.first,
        bottomY: y + (projectsData.length - 1) * reel.step + reel.block,
    };
    y = sections.projects.bottomY + gap * .4;
    place("achievements", achievementRows.length + achievementsData.length, pitch);
    place("education");
    place("courses");
    const bioImageWidth = Math.min(content * .75, height * .46);
    const bioImageHeight = bioImageWidth * CONFIG.detailsLayout.BIO_IMAGE_ASPECT;
    const bioLines = wrapParagraphs(bioVariants[bio], content * .975, body, spacing, ready);
    const bioImageY = y + height * .18;
    const bioY = bioImageY + bioImageHeight + Math.max(heading, height * .128);
    const textY = bioY + heading * 1.6;
    const contentHeight = textY + bioLines.length * pitch;
    sections.bio = { headingY: bioY, bodyY: textY, bottomY: contentHeight };
    const usableHeight = height * .845 - sheetTop;
    return {
        headingFontSize: heading, bodyFontSize: body, bodyLineHeight: pitch,
        projectLineHeight: reel.pitch, bodyTopOffset: heading * 1.65, bodyColumnOffset: 0,
        bodyMaxWidth: content, bioLines, bioImageWidth, bioImageHeight,
        bioImageXOffset: content - bioImageWidth, bioImageY, bioTextOffset: 0, bioTextMaxWidth: content,
        modelGapCenterPx: width / 2, modelAnchorY, sectionLines, achievementRows, sections,
        contentHeight, usableHeight, overflow: Math.max(bioY, contentHeight - usableHeight),
    };
}

export function calculateDetailsLayout({
    viewportWidth,
    viewportHeight,
    bioVariant = DEFAULT_BIO_VARIANT,
    fontsReady = false,
}: DetailsLayoutInput): DetailsLayout {
    if (mobileComposition(viewportWidth, viewportHeight).compact) {
        return mobileDetailsLayout(viewportWidth, viewportHeight, bioVariant, fontsReady);
    }
    const { marginX, marginY } = calculateHeroSafeZone({
        viewportWidth,
        viewportHeight,
    });

    const L = CONFIG.detailsLayout;
    const contentWidth = viewportWidth - marginX * 2;

    const headingFontSize = Math.min(
        Math.max(contentWidth * L.HEADING_SIZE_MULT, L.HEADING_MIN_PX),
        L.HEADING_MAX_PX,
    );
    const bodyFontSize = headingFontSize * L.BODY_SIZE_MULT;
    const bodyLineHeight = bodyFontSize * L.BODY_LINE_HEIGHT_MULT;
    const projectLineHeight = bodyLineHeight * L.PROJECT_ROW_PITCH_MULT;
    const bodyTopOffset = headingFontSize * L.BODY_TOP_OFFSET_MULT;
    const sectionGap = headingFontSize * L.SECTION_GAP_MULT;

    const widestHeading = WIDE_STACKED_SECTION_KEYS.reduce(
        (max, key) =>
            headingLines(DETAILS_SECTION_HEADINGS[key]).reduce(
                (lineMax, line) =>
                    Math.max(
                        lineMax,
                        measureTextWidth(
                            line,
                            headingFontSize,
                            L.LETTER_SPACING,
                            fontsReady,
                        ),
                    ),
                max,
            ),
        0,
    );

    const bodyColumnOffset = widestHeading + viewportWidth * L.GAP_MULT;
    const bodyMaxWidth = contentWidth - bodyColumnOffset;

    const bioImageWidth = contentWidth * L.BIO_IMAGE_WIDTH_MULT;
    const bioImageHeight = bioImageWidth * L.BIO_IMAGE_ASPECT;
    const bioTextOffset = bioImageWidth + viewportWidth * L.BIO_COLUMN_GAP_MULT;
    const bioTextMaxWidth = contentWidth - bioTextOffset;

    const bioLines = wrapParagraphs(
        bioVariants[bioVariant],
        bioTextMaxWidth,
        bodyFontSize,
        L.LETTER_SPACING,
        fontsReady,
    );

    const widestProject = projectsData.reduce(
        (max, project) =>
            Math.max(
                max,
                measureTextWidth(
                    project.name,
                    bodyFontSize,
                    L.LETTER_SPACING,
                    fontsReady,
                ),
            ),
        0,
    );

    const widestSkill = skillsData.reduce(
        (max, skill) =>
            Math.max(
                max,
                measureTextWidth(skill, bodyFontSize, L.LETTER_SPACING, fontsReady),
            ),
        0,
    );

    const linkArrowWidth =
        bodyFontSize * (CONFIG.detailsLink.ARROW_GAP_MULT + CONFIG.detailsLink.ARROW_SIZE_MULT);
    const buttonPadWidth = bodyFontSize * CONFIG.detailsLink.BUTTON_PAD_X_EM * 2;
    const projectsRightEdge =
        marginX + bodyColumnOffset + widestProject + linkArrowWidth + buttonPadWidth;
    const skillsLeftEdge = viewportWidth - marginX - widestSkill;
    const modelGapCenterPx = (projectsRightEdge + skillsLeftEdge) / 2;

    const sectionLines: Record<DetailsListSectionKey, string[]> = {
        experience: [...DETAILS_SECTION_CONTENT.experience.wideLines],
        skills: [...DETAILS_SECTION_CONTENT.skills.wideLines],
        projects: [...DETAILS_SECTION_CONTENT.projects.wideLines],
        achievements: [...DETAILS_SECTION_CONTENT.achievements.wideLines],
        education: [...DETAILS_SECTION_CONTENT.education.wideLines],
        courses: [...DETAILS_SECTION_CONTENT.courses.wideLines],
    };
    const achievementRows = achievementsData.map(({ name, link }) => ({ text: name, href: link }));

    const lineHeights: Record<DetailsListSectionKey, number> = {
        experience: bodyLineHeight,
        projects: projectLineHeight,
        achievements: bodyLineHeight,
        education: bodyLineHeight,
        courses: bodyLineHeight,
        skills: bodyLineHeight,
    };

    const cursors: Record<DetailsColumn, number> = { left: 0, right: 0 };
    const offsets = {} as Record<DetailsSectionKey, DetailsSectionOffsets>;

    const place = (key: DetailsListSectionKey, column: DetailsColumn) => {
        const top = cursors[column];
        const headingHeight = headingBlockHeight(
            DETAILS_SECTION_HEADINGS[key],
            headingFontSize,
        );
        const height = Math.max(
            headingHeight,
            bodyTopOffset + sectionLines[key].length * lineHeights[key],
        );
        const inkHeight = Math.max(
            headingHeight,
            bodyTopOffset +
                (sectionLines[key].length - 1) * lineHeights[key] +
                bodyLineHeight,
        );

        offsets[key] = {
            headingY: top,
            bodyY: top + bodyTopOffset,
            bottomY: top + inkHeight,
        };
        cursors[column] = top + height + sectionGap;
    };

    for (const key of WIDE_STACKED_SECTION_KEYS) place(key, "left");
    place("skills", "right");

    const topInset =
        viewportHeight * -L.TARGET_BASE_Y_MULT + marginY * L.SECTION_TOP_OFF_MULT;
    const bottomInset = marginY * L.SECTION_TOP_OFF_MULT;
    const usableHeight = Math.max(0, viewportHeight - topInset - bottomInset);

    const detailsHeight = Math.max(
        0,
        Math.max(cursors.left, cursors.right) - sectionGap,
    );
    const detailsOverflow = Math.max(0, detailsHeight - usableHeight);

    const bioTopY = detailsOverflow + viewportHeight;
    const bioTextY = bioTopY + headingFontSize * L.BIO_CONTENT_TOP_MULT;

    const bioHeight = Math.max(
        bioImageHeight,
        bioTextY - bioTopY + bioLines.length * bodyLineHeight,
    );
    offsets.bio = {
        headingY: bioTopY,
        bodyY: bioTextY,
        bottomY: bioTopY + bioHeight,
    };
    const bioOverflow = Math.max(0, bioHeight - usableHeight);

    const contentHeight = bioTopY + bioHeight;
    const overflow = bioTopY + bioOverflow;

    return {
        headingFontSize,
        bodyFontSize,
        bodyLineHeight,
        projectLineHeight,
        bodyTopOffset,
        bodyColumnOffset,
        bodyMaxWidth,
        bioLines,
        bioImageWidth,
        bioImageHeight,
        bioImageXOffset: 0,
        bioImageY: bioTopY,
        bioTextOffset,
        bioTextMaxWidth,
        modelGapCenterPx,
        modelAnchorY:
            offsets.projects.bodyY +
            (projectsData.length * projectLineHeight) / 2,
        sectionLines,
        achievementRows,
        sections: offsets,
        contentHeight,
        usableHeight,
        overflow,
    };
}

export function calculateDetailsOverflowViewports({
    viewportWidth,
    viewportHeight,
    bioVariant,
    fontsReady,
}: DetailsLayoutInput): number {
    if (viewportHeight <= 0) return 0;

    const { overflow } = calculateDetailsLayout({
        viewportWidth,
        viewportHeight,
        bioVariant,
        fontsReady,
    });
    return overflow / viewportHeight;
}
