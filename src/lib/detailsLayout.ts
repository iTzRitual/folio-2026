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
    projectStage: {
        topInset: number;
        step: number;
        travel: number;
        previewWidth: number;
        rowWidth: number;
        fontSize: number;
    } | null;
    bodyTopOffset: number;
    bodyColumnOffset: number;
    bodyMaxWidth: number;
    sideOutset: number;
    skillsInset: number;
    bioLines: string[];
    bioImageWidth: number;
    bioImageHeight: number;
    bioImageXOffset: number;
    bioImageY: number;
    bioTextOffset: number;
    bioTextMaxWidth: number;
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
        bodyMaxWidth: content, sideOutset: 0, skillsInset: 0, bioLines, bioImageWidth, bioImageHeight,
        bioImageXOffset: content - bioImageWidth, bioImageY, bioTextOffset: 0, bioTextMaxWidth: content,
        projectStage: null, modelAnchorY, sectionLines, achievementRows, sections,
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
    const safeWidth = viewportWidth - marginX * 2;
    const contentWidth = Math.max(safeWidth, L.SHEET_MIN_WIDTH);
    const sideOutset = (contentWidth - safeWidth) / 2;
    const columnSpan = Math.min(viewportWidth, contentWidth * L.COLUMN_SPAN_LIMIT);
    const skillsInset = columnSpan * L.RIGHT_TITLE_OFFSET_MULT;

    const headingFontSize = Math.min(
        Math.max(contentWidth * L.HEADING_SIZE_MULT, L.HEADING_MIN_PX),
        L.HEADING_MAX_PX,
    );
    const bodyFontSize = Math.max(L.BODY_MIN_PX, headingFontSize * L.BODY_SIZE_MULT);
    const bodyLineHeight = bodyFontSize * L.BODY_LINE_HEIGHT_MULT;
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

    const bodyColumnOffset = widestHeading + columnSpan * L.GAP_MULT;
    const bodyMaxWidth = contentWidth - bodyColumnOffset;

    const bioImageWidth = contentWidth * L.BIO_IMAGE_WIDTH_MULT;
    const bioImageHeight = bioImageWidth * L.BIO_IMAGE_ASPECT;
    const bioTextOffset = bioImageWidth + columnSpan * L.BIO_COLUMN_GAP_MULT;
    const bioTextMaxWidth = contentWidth - bioTextOffset;

    const bioLines = wrapParagraphs(
        bioVariants[bioVariant],
        bioTextMaxWidth,
        bodyFontSize,
        L.LETTER_SPACING,
        fontsReady,
    );

    const topInset =
        viewportHeight * -L.TARGET_BASE_Y_MULT + marginY * L.SECTION_TOP_OFF_MULT;
    const bottomInset = marginY * L.SECTION_TOP_OFF_MULT;
    const usableHeight = Math.max(0, viewportHeight - topInset - bottomInset);
    const projectLineHeight = Math.max(
        L.PROJECT_ROW_MIN_PX,
        Math.min(bodyLineHeight * L.PROJECT_ROW_PITCH_MULT, usableHeight / projectsData.length),
    );
    const projectHeight = projectLineHeight * projectsData.length;
    const widest = Math.max(...projectsData.map(item =>
        measureTextWidth(item.name, bodyFontSize, L.LETTER_SPACING, fontsReady),
    ));
    const rowEm = widest / bodyFontSize + 4.6;
    const rowSpace = bodyMaxWidth - bodyFontSize * L.PROJECT_ROW_GAP_EM;
    const previewWidth = Math.min(
        viewportWidth * CONFIG.projectPreview.WIDTH_FRACTION,
        projectHeight * CONFIG.projectPreview.ASPECT,
        bodyMaxWidth * .52,
        Math.max(bodyMaxWidth * .4, rowSpace - rowEm * L.BODY_MIN_PX),
    );
    const rowWidth = rowSpace - previewWidth;
    const step = Math.round(viewportHeight * L.PROJECT_SCROLL_STEP);
    const projectStage = {
        topInset,
        step,
        travel: projectHeight <= usableHeight + 1 ? step * (projectsData.length - 1) : 0,
        previewWidth,
        rowWidth,
        fontSize: Math.min(bodyFontSize * 1.1, rowWidth / rowEm),
    };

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

    place("skills", "right");
    for (const key of WIDE_STACKED_SECTION_KEYS) {
        if (key !== "projects") {
            place(key, "left");
            continue;
        }
        const top = Math.max(cursors.left, offsets.skills.bottomY + sectionGap);
        const bottomY = top + projectHeight + projectStage.travel;
        offsets.projects = { headingY: top, bodyY: top + projectLineHeight / 2, bottomY };
        cursors.left = bottomY + sectionGap;
    }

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
        sideOutset,
        skillsInset,
        bioLines,
        bioImageWidth,
        bioImageHeight,
        bioImageXOffset: 0,
        bioImageY: bioTopY,
        bioTextOffset,
        bioTextMaxWidth,
        projectStage,
        modelAnchorY: offsets.projects.bodyY + projectHeight / 2,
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
