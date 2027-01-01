import { mobileComposition, projectReel, type StudioDevice } from "./mobileComposition";
import { featuredRail, RAIL, railModes } from "@/config/studyRail";
import { CONFIG } from "@/config/constants";
import {
    projectsData,
    projectCaptions,
    cvProjectNames,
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
import { measureQualifications } from "./qualificationsLayout";
import { measureExperience } from "./experienceLayout";
import { measureBio } from "./bioLayout";
import { measureTextWidth, wrapText } from "./textMetrics";
import { measureTools } from "./toolkitLayout";

export interface DetailsSectionOffsets {
    headingY: number;
    bodyY: number;
    bottomY: number;
}

export interface DetailsLayout {
    sectionGap: number;
    headingFontSize: number;
    bodyFontSize: number;
    bodyLineHeight: number;
    projectLineHeight: number;
    projectStage: {
        compact: boolean;
        captions?: ReturnType<typeof measureProjectCaptions>;
        rail?: { inset: number; height: number; flow?: { focus: number; label: number; span: number } };
        rows: number;
        first: number;
        block: number;
        panelHeight: number;
        previewX: number;
        previewTop: number;
        topInset: number;
        step: number;
        travel: number;
        previewWidth: number;
        previewStart?: number;
        previewEnd?: number;
        rowWidth: number;
        fontSize: number;
        type: ReturnType<typeof projectTypography>;
    };
    bodyTopOffset: number;
    bodyColumnOffset: number;
    bodyMaxWidth: number;
    sideOutset: number;
    tools: ReturnType<typeof measureTools>;
    bio: ReturnType<typeof measureBio>["bio"];
    portrait?: { sheetWidth: number; copyRight: number };
    preface?: PrefaceLayout;
    bioImageWidth: number;
    bioImageHeight: number;
    bioImageY: number;
    modelAnchorY: number;
    experience: ReturnType<typeof measureExperience>;
    sectionLines: Record<DetailsListSectionKey, string[]>;
    qualifications: ReturnType<typeof measureQualifications>;
    sections: Record<DetailsSectionKey, DetailsSectionOffsets>;
    contentHeight: number;
    usableHeight: number;
    overflow: number;
}

export interface PortraitLayoutOptions {
    gap: number;
    minGutterEm: number;
}

export interface PrefaceLayout {
    em: number;
    line: number;
    top: number;
    lines: string[];
    spacing: number;
    height: number;
}

export type PrefaceMeasure = (sheet: {
    width: number;
    height: number;
    room: number;
    ready: boolean;
}) => PrefaceLayout;

export type ProjectStops = number | "all";

interface DetailsLayoutInput {
    viewportWidth: number;
    viewportHeight: number;
    bioVariant?: BioVariant;
    fontsReady?: boolean;
    editedPacing?: boolean;
    cvProjects?: boolean;
    projectStops?: ProjectStops;
    projectCaptions?: boolean;
    device?: StudioDevice;
    portrait?: PortraitLayoutOptions;
    preface?: PrefaceMeasure;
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

function projectTypography(width: number, pitch: number, fontSize: number, ready: boolean) {
    const cfg = CONFIG.detailsLayout;
    const prefix = fontSize * 1.94;
    const noteSize = Math.max(13, fontSize * .78);
    return projectsData.map(item => {
        const annotation = projectCaptions[item.slug];
        const titleSpan = measureTextWidth(item.title, 100, cfg.PROJECT_TYPE_TRACKING, ready, 800) / 100;
        const noteSpan = measureTextWidth(annotation, noteSize, cfg.LETTER_SPACING, ready);
        const extraWidth = annotation ? noteSpan + noteSize * ("litepaper" in item ? 2 : 1) : 0;
        const focusSize = Math.min(
            cfg.PROJECT_TITLE_MULT * fontSize,
            cfg.PROJECT_FOCUS_MULT * pitch,
            (width - prefix - extraWidth) / (titleSpan + 1),
        );
        return { annotation, titleSpan, prefix, noteSize, extraWidth, focusSize };
    });
}

export function measureProjectCaptions(
    title: number, ready: boolean, width?: number,
    field: "caption" | "contribution" | "credit" = "caption", vertical = false,
) {
    const { LETTER_SPACING, PROJECT_CAPTION: C } = CONFIG.detailsLayout;
    const boost = field === "contribution" && vertical ? RAIL.captions.verticalBoost : 0;
    const size = Math.max(C.MIN, title * C.SCALE) + boost;
    const lineHeight = size * C.LEADING;
    const measure = width ?? size * C.MEASURE;
    const advance = (text: string) => measureTextWidth(text, size, LETTER_SPACING, ready);
    const inset = (text: string) => measureTextWidth(text, title, LETTER_SPACING, ready) + title * RAIL.captions.inlineGap;
    const inline = field === "credit" && projectsData.every(item => inset(item.title) + advance(item.credit) <= measure);
    const offset = inline ? -lineHeight / 2 : title * C.OFFSET;
    const rows = projectsData.map(item => {
        const caption = item[field];
        let lines = wrapText(caption, measure, size, LETTER_SPACING, ready);
        const target = advance(caption) / lines.length;
        for (let limit = target; lines.length > 1 && limit < measure; limit += size * C.BALANCE_STEP) {
            const fit = wrapText(caption, limit, size, LETTER_SPACING, ready);
            if (fit.length !== lines.length) continue;
            lines = fit;
            break;
        }
        return { lines, width: Math.max(...lines.map(advance)), inset: inline ? inset(item.title) : 0 };
    });
    const height = offset + lineHeight * Math.max(...rows.map(row => row.lines.length));
    return { size, lineHeight, offset, height, rows, measure };
}

function verticalRail(viewWidth: number, content: number, height: number, sheetTop: number, heading: number, body: number, ready: boolean, credits: boolean) {
    const V = CONFIG.mobile.STUDIO.VERTICAL_RAIL;
    const floor = height * (1 - CONFIG.detailsCurl.RADIUS_MULT);
    const span = floor - sheetTop;
    const width = viewWidth > height ? Math.min(viewWidth * V.WIDE_WIDTH, content) : content;
    const { aspect } = railModes[featuredRail.mode];
    const preview = width / aspect;
    const label = Math.min(body, V.LABEL_MAX, Math.max(V.LABEL_MIN, preview * V.LABEL_SCALE));
    const C = CONFIG.detailsLayout.PROJECT_CAPTION;
    const gap = credits ? C.VERTICAL_GAP : V.GAP;
    const head = heading * (credits && viewWidth > height ? C.WIDE_HEAD : V.HEAD);
    const narrowest = Math.min(preview, Math.max(label * gap, span - head - label * (V.FOOT + gap)));
    const reach = viewWidth / 2 + narrowest * aspect * (.5 - V.DEEP.loss * (.5 + V.SWING)) - label / 2;
    const captions = credits ? measureProjectCaptions(label, ready, Math.min(reach, width * C.VERTICAL_WIDTH)) : undefined;
    const extra = captions ? captions.height - captions.offset : 0;
    const foot = label * V.FOOT + extra;
    const film = Math.min(preview, Math.max(label * gap, span - head - foot));
    const first = head + film / 2;
    const step = Math.round(film + label * gap + extra);
    const block = first + film / 2 + foot;
    const focus = (span - (credits ? foot : 0)) / 2 - first;
    return {
        captions,
        rail: { inset: 0, height: film, flow: { focus, label, span } },
        rows: projectsData.length, first, block, panelHeight: block, step, travel: step * (projectsData.length - 1),
    };
}

function mobileDetailsLayout(width: number, height: number, bio: BioVariant, ready: boolean, credits: boolean, device?: StudioDevice): DetailsLayout {
    const reel = projectReel(width, height, device);
    const { content, sheetTop, studio, columns, offset } = reel;
    const S = CONFIG.mobile.STUDIO;
    const axis = studio?.variant === "a";
    const heading = columns ? Math.min(reel.heading, content * .041) : reel.heading;
    const body = studio ? reel.body : Math.max(16, Math.min(22, content * .05));
    const measure = content - offset;
    const usableHeight = studio ? height - sheetTop - Math.max(height * .109, reel.bottom) : height * .845 - sheetTop;
    const projectFont = Math.max(15, Math.min(22, reel.pitch * .37, reel.rowWidth * .052));
    const type = projectTypography(reel.rowWidth, reel.pitch, projectFont, ready);
    const rowWidth = reel.horizontal && type.some(row => row.focusSize <= projectFont)
        ? Math.max(reel.rowWidth, reel.previewX - reel.previewWidth / 2 - projectFont)
        : reel.rowWidth;
    const pitch = body * 1.4;
    const experience = measureExperience(measure, body, true, ready);
    const qualifications = measureQualifications(measure, body, ready);
    const tools = measureTools(measure, body, ready, { availableHeight: usableHeight, allowLowRow: !!studio });
    const sectionLines = {
        experience: [...DETAILS_SECTION_CONTENT.experience.wideLines],
        skills: [...DETAILS_SECTION_CONTENT.skills.wideLines],
        projects: projectsData.map(item => item.title),
        achievements: qualifications.achievements.runs.map(run => run.text),
        education: qualifications.education.runs.map(run => run.text),
        courses: qualifications.courses.runs.map(run => run.text),
    };
    const sections = {} as Record<DetailsSectionKey, DetailsSectionOffsets>;
    const gap = Math.min(height * .125, 125, studio ? body * S.SECTION_GAP_MAX_EM : Infinity);
    const lead = columns ? heading * .3 : heading * 1.65;
    let y = 0;
    const { HEADING_LINE, HEADING_GAP } = CONFIG.experience.COMPACT;
    const experienceTop = columns ? lead : heading * HEADING_LINE + body * HEADING_GAP;
    sections.experience = { headingY: 0, bodyY: experienceTop, bottomY: experienceTop + experience.height };
    y = sections.experience.bottomY + gap;
    const modelAnchorY = y + Math.min(content, height * .6) * .22;
    if (!studio) y += Math.min(content, height * .6) * .44 + gap * .5;
    const settings = S.RAIL;
    const plate = axis ? S.AXIS.plate : S.TYPE.plate;
    const vertical = studio && (width <= height || (studio.touch && height >= S.VERTICAL_RAIL.TABLET_MIN_HEIGHT));
    const flow = vertical ? verticalRail(width, content, height, sheetTop, heading, body, ready, credits) : undefined;
    const C = CONFIG.detailsLayout.PROJECT_CAPTION;
    const captions = flow?.captions ?? (credits && studio ? measureProjectCaptions(body, ready,
        Math.max(C.LANDSCAPE_MIN_EM * C.MIN, width * C.LANDSCAPE_WIDTH)) : undefined);
    const head = heading * (captions ? C.WIDE_HEAD : settings.head);
    const foot = captions ? body * RAIL.coast.label + captions.height : body * settings.clearance;
    const film = Math.max(captions ? S.VERTICAL_RAIL.TOUCH : 60, Math.min(width * plate / railModes[featuredRail.mode].aspect, usableHeight - head - foot));
    const inset = Math.max(0, (usableHeight - head - film - foot) * (axis ? .37 : .2));
    const block = flow?.block ?? (studio ? inset + head + film + foot : reel.block);
    const step = flow?.step ?? (studio ? Math.round(Math.max(124, height * settings.step)) : reel.step);
    const first = flow?.first ?? reel.first;
    const travel = (projectsData.length - 1) * step;
    sections.projects = {
        headingY: y,
        bodyY: y + first,
        bottomY: y + travel + block,
    };
    y = sections.projects.bottomY + gap * (studio ? 1 : .4);
    for (const key of ["achievements", "skills", "education", "courses"] as const) {
        const bodyY = y + experienceTop;
        const bottomY = bodyY + (key === "skills" ? tools.height : qualifications[key].height);
        sections[key] = { headingY: y, bodyY, bottomY };
        y = bottomY + gap;
    }
    const { bounds, ...biography } = measureBio({
        width: content, height, top: sheetTop, start: y + height * (studio ? .045 : .18),
        usableHeight, title: heading, body, column: offset, ready, variant: bio,
    });
    sections.bio = bounds;
    return {
        sectionGap: gap, headingFontSize: heading, bodyFontSize: body, bodyLineHeight: pitch,
        projectLineHeight: reel.pitch, bodyTopOffset: lead, bodyColumnOffset: offset,
        bodyMaxWidth: measure, sideOutset: 0, tools, ...biography,
        projectStage: {
            compact: true, captions, rows: flow?.rows ?? reel.rows, first, block, panelHeight: block,
            rail: flow?.rail ?? (studio ? { inset, height: film } : undefined),
            previewX: reel.previewX, previewTop: reel.previewTop, topInset: sheetTop,
            previewWidth: reel.previewWidth, rowWidth, step, travel,
            fontSize: projectFont,
            type: rowWidth === reel.rowWidth ? type : projectTypography(rowWidth, reel.pitch, projectFont, ready),
        },
        modelAnchorY, experience, sectionLines, qualifications, sections,
        usableHeight,
    };
}

export function desktopSheetTop(viewportHeight: number, marginY: number, tablet = false) {
    const lift = tablet ? CONFIG.mobile.STUDIO.VERTICAL_RAIL.TABLET_LIFT : 0;
    return viewportHeight * (.5 + lift) - marginY * CONFIG.detailsLayout.SECTION_TOP_OFF_MULT;
}

export function detailsEntryOffset(viewportHeight: number, progress: number) {
    const { SECTION_TRAVEL_MULT, TARGET_BASE_Y_MULT } = CONFIG.detailsLayout;
    return viewportHeight * (SECTION_TRAVEL_MULT + TARGET_BASE_Y_MULT) * (1 - progress);
}

export function desktopTypeSizes(contentWidth: number) {
    const L = CONFIG.detailsLayout;
    const headingFontSize = Math.min(
        Math.max(contentWidth * L.HEADING_SIZE_MULT, L.HEADING_MIN_PX),
        L.HEADING_MAX_PX,
    );
    const bodyFontSize = Math.max(L.BODY_MIN_PX, headingFontSize * L.BODY_SIZE_MULT);
    return { headingFontSize, bodyFontSize };
}

export function calculateDetailsLayout({
    viewportWidth,
    viewportHeight,
    bioVariant = DEFAULT_BIO_VARIANT,
    fontsReady = false,
    editedPacing = false,
    cvProjects = false,
    projectStops,
    projectCaptions = false,
    device,
    portrait: portraitOptions,
    preface: measurePreface,
}: DetailsLayoutInput): DetailsLayout {
    const { compact, tablet } = mobileComposition(viewportWidth, viewportHeight, device);
    if (compact) {
        return mobileDetailsLayout(viewportWidth, viewportHeight, bioVariant, fontsReady, projectCaptions, device);
    }
    const { marginX, marginY, extraMarginX } = calculateHeroSafeZone({
        viewportWidth,
        viewportHeight,
    });

    const L = CONFIG.detailsLayout;
    const safeWidth = viewportWidth - marginX * 2;
    const contentWidth = Math.max(safeWidth, L.SHEET_MIN_WIDTH);
    const sideOutset = (contentWidth - safeWidth) / 2;
    const columnSpan = Math.min(viewportWidth, contentWidth * L.COLUMN_SPAN_LIMIT);

    const { headingFontSize, bodyFontSize } = desktopTypeSizes(contentWidth);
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
    const experience = measureExperience(bodyMaxWidth, bodyFontSize, false, fontsReady);

    const topInset = viewportHeight * (.5 - L.TARGET_BASE_Y_MULT) - desktopSheetTop(viewportHeight, marginY, tablet);
    const bottomInset = marginY * L.SECTION_TOP_OFF_MULT;
    const usableHeight = Math.max(0, viewportHeight - topInset - bottomInset);
    const lead = headingFontSize * L.PROJECT_HEADROOM;
    const projectLineHeight = cvProjects ? bodyLineHeight * CONFIG.cvProjects.ROW_PITCH : Math.max(
        L.PROJECT_ROW_MIN_PX,
        Math.min(bodyLineHeight * L.PROJECT_ROW_PITCH_MULT, (usableHeight - lead) / projectsData.length),
    );
    const listHeight = lead + projectLineHeight * projectsData.length;
    const previewWidth = Math.min(
        contentWidth * L.PROJECT_FILM_WIDTH,
        (usableHeight - headingFontSize) * CONFIG.projectPreview.ASPECT,
        listHeight * CONFIG.projectPreview.ASPECT,
        viewportHeight * L.PROJECT_FILM_HEIGHT * CONFIG.projectPreview.ASPECT,
    );
    const filmHeight = previewWidth / CONFIG.projectPreview.ASPECT;
    const projectHeight = Math.max(listHeight, filmHeight * (1 + L.PROJECT_FILM_HEADROOM));
    const step = Math.round(viewportHeight * L.PROJECT_SCROLL_STEP);
    const stops = projectStops === "all" ? projectsData.length : projectStops ?? projectsData.length;
    const canPin = projectStops === "all" || projectHeight <= usableHeight + 1;
    const rowWidth = contentWidth * L.PROJECT_LIST_WIDTH;
    const fontSize = Math.min(bodyFontSize * 1.1, projectLineHeight * .42);
    const projectStage: DetailsLayout["projectStage"] = {
        compact: false,
        rows: projectsData.length,
        first: lead + projectLineHeight / 2,
        block: projectHeight,
        panelHeight: projectHeight + (projectStops === undefined ? 0 : sectionGap),
        previewX: contentWidth - previewWidth / 2,
        previewTop: (Math.min(projectHeight, usableHeight) + filmHeight * L.PROJECT_FILM_HEADROOM) / 2,
        topInset,
        step,
        travel: canPin ? step * (Math.max(1, Math.min(projectsData.length, stops)) - 1) : 0,
        previewWidth,
        rowWidth,
        fontSize,
        type: projectTypography(rowWidth, projectLineHeight, fontSize, fontsReady),
    };

    if (tablet && projectStops === "all" && !cvProjects) {
        Object.assign(projectStage, verticalRail(viewportWidth, safeWidth, viewportHeight, topInset, headingFontSize, bodyFontSize, fontsReady, projectCaptions));
    } else if (projectCaptions && projectStops === "all" && !cvProjects) {
        projectStage.captions = measureProjectCaptions(bodyFontSize, fontsReady);
    }

    const qualifications = measureQualifications(bodyMaxWidth, bodyFontSize, fontsReady);
    const tools = measureTools(bodyMaxWidth, bodyFontSize, fontsReady);
    const sectionLines: Record<DetailsListSectionKey, string[]> = {
        experience: [...DETAILS_SECTION_CONTENT.experience.wideLines],
        skills: [...DETAILS_SECTION_CONTENT.skills.wideLines],
        projects: cvProjects ? cvProjectNames : [...DETAILS_SECTION_CONTENT.projects.wideLines],
        achievements: qualifications.achievements.runs.map(run => run.text),
        education: qualifications.education.runs.map(run => run.text),
        courses: qualifications.courses.runs.map(run => run.text),
    };

    const preface = measurePreface?.({
        width: contentWidth,
        height: viewportHeight,
        room: usableHeight,
        ready: fontsReady,
    });
    let cursor = preface?.height ?? 0;
    const offsets = {} as Record<DetailsSectionKey, DetailsSectionOffsets>;

    let portrait: DetailsLayout["portrait"];
    const placeCvProjects = () => {
        const top = cursor;
        const headingHeight = headingBlockHeight(
            DETAILS_SECTION_HEADINGS.projects,
            headingFontSize,
        );
        const listHeight = Math.max(
            headingHeight,
            bodyTopOffset + sectionLines.projects.length * projectLineHeight,
        );
        const inkHeight = Math.max(
            headingHeight,
            bodyTopOffset +
                (sectionLines.projects.length - 1) * projectLineHeight +
                bodyLineHeight,
        );

        offsets.projects = {
            headingY: top,
            bodyY: top + bodyTopOffset,
            bottomY: top + inkHeight,
        };
        cursor = top + listHeight + sectionGap;
        const { CENTER, SIDE_GAP, WIDTH } = CONFIG.cvProjects;
        const { BUTTON_PAD_X_EM, ARROW_GAP_MULT, ARROW_SIZE_MULT } = CONFIG.detailsLink;
        const measure = (text: string) => measureTextWidth(text, bodyFontSize, L.LETTER_SPACING, fontsReady);
        const rowWidth = Math.max(...cvProjectNames.map(measure))
            + bodyFontSize * (BUTTON_PAD_X_EM * 2 + ARROW_GAP_MULT + ARROW_SIZE_MULT);
        const left = bodyColumnOffset + rowWidth;
        const start = offsets.experience.bottomY;
        const right = contentWidth;
        const first = bodyTopOffset + bodyFontSize / 2;
        const block = offsets.projects.bottomY - offsets.projects.headingY;
        const { RADIUS_MULT, MAX_ANGLE } = CONFIG.detailsCurl;
        const floor = viewportHeight * (1 - RADIUS_MULT * Math.sin(MAX_ANGLE)) - topInset;
        const clearance = bodyFontSize * (CONFIG.cvProjects.FOLD_GAP_EM + CONFIG.cvProjects.REENTRY_GAP_EM);
        const room = Math.floor(floor - start - clearance);
        const height = room > bodyLineHeight ? Math.min(block - bodyLineHeight, room) : block - bodyLineHeight;
        const width = Math.max(0, Math.min((viewportWidth - 2 * extraMarginX) * WIDTH, (right - left) / (1 + SIDE_GAP * 2),
            height * CONFIG.projectPreview.ASPECT));
        const space = width * (.5 + SIDE_GAP);
        projectStage.previewX = Math.min(right - space, Math.max(left + space, contentWidth / 2 + viewportWidth * CENTER));
        projectStage.previewTop = first + projectLineHeight * (projectsData.length - 1) / 2;
        projectStage.previewWidth = width;
        projectStage.previewStart = start - offsets.projects.headingY;
        const lastRow = first + projectLineHeight * (projectsData.length - 1);
        const lastFrame = lastRow - projectLineHeight / 2 + width / CONFIG.projectPreview.ASPECT
            + bodyFontSize * CONFIG.cvProjects.FOLD_GAP_EM;
        projectStage.previewEnd = Math.max(cursor - offsets.projects.headingY - bodyLineHeight, lastFrame);
        cursor = offsets.projects.headingY + projectStage.previewEnd + bodyLineHeight;
        projectStage.block = block;
        projectStage.panelHeight = block;
        projectStage.first = first;
        projectStage.rowWidth = rowWidth;
        projectStage.fontSize = bodyFontSize;
        projectStage.step = projectLineHeight;
        projectStage.travel = 0;

        if (portraitOptions && width > 0) {
            const button = bodyFontSize * (BUTTON_PAD_X_EM + ARROW_GAP_MULT + ARROW_SIZE_MULT);
            const copyRight = bodyColumnOffset + Math.max(
                ...sectionLines.achievements.map(line => measure(line) + button),
                ...sectionLines.education.map(measure),
                ...sectionLines.courses.map(measure),
            );
            if (contentWidth - copyRight > bodyFontSize * portraitOptions.minGutterEm) {
                portrait = { sheetWidth: contentWidth, copyRight };
            }
        }
    };

    for (const key of WIDE_STACKED_SECTION_KEYS) {
        if (key === "projects" && cvProjects) {
            placeCvProjects();
            continue;
        }
        const bodyY = key === "projects" ? cursor + projectStage.first : cursor;
        const height = key === "projects" ? projectStage.panelHeight + projectStage.travel
            : key === "experience" ? experience.height
            : key === "skills" ? tools.height
            : qualifications[key].height;
        const bottomY = cursor + height;
        offsets[key] = { headingY: cursor, bodyY, bottomY };
        cursor = bottomY + sectionGap;
    }

    const detailsHeight = Math.max(0, cursor - sectionGap);
    const detailsOverflow = Math.max(0, detailsHeight - usableHeight);

    let bioStep = viewportHeight;
    if (projectStops === "all") {
        const { SECTIONS, MIN_VIEWPORT, MAX_VIEWPORT } = L.BIO_GAP;
        const gap = Math.min(viewportHeight * MAX_VIEWPORT, Math.max(sectionGap * SECTIONS, viewportHeight * MIN_VIEWPORT));
        bioStep = Math.min(viewportHeight, usableHeight + gap);
    } else if (editedPacing) {
        bioStep = Math.min(viewportHeight, usableHeight + Math.max(sectionGap, viewportHeight * CONFIG.projectGallery.BIO_GAP));
    }
    const bioTopY = detailsOverflow + bioStep + (portrait && portraitOptions ? viewportHeight * portraitOptions.gap : 0);
    const { bounds, ...biography } = measureBio({
        width: contentWidth, height: viewportHeight, top: topInset, start: bioTopY,
        usableHeight, title: headingFontSize, body: bodyFontSize, column: bodyColumnOffset, ready: fontsReady, variant: bioVariant,
    });
    offsets.bio = bounds;

    return {
        preface,
        sectionGap,
        headingFontSize,
        bodyFontSize,
        bodyLineHeight,
        projectLineHeight,
        bodyTopOffset,
        bodyColumnOffset,
        bodyMaxWidth,
        sideOutset,
        tools,
        ...biography,
        portrait,
        projectStage,
        modelAnchorY: offsets.projects.headingY + projectHeight / 2,
        experience,
        sectionLines,
        qualifications,
        sections: offsets,
        usableHeight,
    };
}

export function calculateDetailsOverflowViewports(input: DetailsLayoutInput): number {
    const { viewportHeight } = input;
    if (viewportHeight <= 0) return 0;
    const { overflow } = calculateDetailsLayout(input);
    return overflow / viewportHeight;
}
