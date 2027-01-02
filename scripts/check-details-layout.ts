import { sampleVertical, verticalPath } from "@/components/FolioStudies/Sequence/Rail/verticalPath";
import { projectScroll } from "@/lib/projectScroll";
import { entrySurface, linkPosition, resumePosition } from "@/lib/readingEntry";
import { readingPosition, readingTarget } from "@/lib/readingPosition";
import { restingScroll } from "@/components/RecordContact/settleScroll";
import { typeset } from "@/components/FolioStudies/Entrance/signature";
import { spacePose } from "@/components/FolioStudies/Power/motion";
import { studioTitle } from "@/components/FolioStudies/Space/layout";
import { SPACE } from "@/config/studySpace";
import { projectProjection } from "@/lib/projectGallery";
import { cornerLayout } from "@/components/FolioStudies/Sequence/Corner/layout";
import { advance, createTurn } from "@/components/FolioStudies/Sequence/Corner/turn";
import { alignment, createCut, nextCut } from "@/components/FolioStudies/Sequence/montage";
import { MATCH } from "@/config/studySequence";
import assert from "node:assert/strict";
import { Euler, Mesh, ShaderLib, Vector3, type WebGLProgramParametersWithUniforms } from "three";
import { CONFIG } from "@/config/constants";
import { focusEasing, focusTravel, pageScrollEasing, sectionEasing, sectionTravel } from "@/lib/pageScrollMotion";
import { COMPOSITION } from "@/config/studyComposition";
import { closeProfile, frameIndex, frameStudies, profileIndex, profileStudies } from "@/config/studyFrames";
import { PROJECTION } from "@/config/studyProjection";
import { createProfileFit, fitProfile } from "@/components/FolioStudies/Frames/profile";
import { listIndex, listStudies } from "@/config/studyLists";
import { indexTypeChoice, indexTypes, scaleChoice, scaleStudies } from "@/config/studyIndexType";
import { projectSpacing, sectionColumn } from "@/components/FolioStudies/Projection/spacing";
import { sequenceLayout } from "@/components/FolioStudies/Sequence/layout";
import { createTravel, travel } from "@/components/FolioStudies/Sequence/travel";
import { sequenceIndex, sequenceStudies } from "@/config/studySequence";
import { featuredRail, finishes, RAIL, railMode, railModes } from "@/config/studyRail";
import { createTransport, railExposure, railLayout, railOffset, railUnfold } from "@/lib/rail/transport";
import { joinPlate, reel } from "@/components/FolioStudies/Sequence/Rail/materials";
import { foldEdge, foldStep } from "@/components/FolioStudies/Sequence/Rail/fold";
import { arcPoint, arcStep } from "@/lib/rail/arcStep";
import { createCoast } from "@/lib/rail/coast";
import { coastInk, coastVertex } from "@/components/FolioStudies/Sequence/Rail/coastGlass";
import { applyCurlShader, curlUniforms, SHEET_CURL_GLSL } from "@/lib/detailsCurl";
import { coastOffset, createSpine, typeRange } from "@/lib/rail/spine";
import { createInversion } from "@/components/FolioStudies/Sequence/Rail/inversion";
import { createGesture, cursorLayout } from "@/components/FolioStudies/Sequence/Cursors/motion";
import { projectIndex, projectLane, indexRow } from "@/components/FolioStudies/ProjectList/layout";
import { createListMotion, moveIndex } from "@/components/FolioStudies/ProjectList/motion";
import { lensInspection } from "@/components/FolioStudies/Frames/inspection";
import { BYLINE, QUOTE, bylineStudies, quoteStudies } from "@/config/studyQuote";
import { bylineGap, bylineInk, bylineLines, bylineOpacity, quoteDistance, quoteInk, quoteLift, quoteMeasure } from "@/components/FolioStudies/Quote/motion";
import { PORTRAIT } from "@/config/studyPortrait";
import { carried, lead, pause, prefaces } from "@/components/FolioStudies/Composition/measure";
import { afterCopy } from "@/data/afterCopy";
import { fields, lines, readEdition, screens, titles } from "@/app/lab/after/[study]/editions";
import { frameSample } from "@/app/lab/after/measure";
import { SAMPLE_SECONDS } from "@/config/studyMeter";
import { portraitCopyLead, portraitFrame } from "@/components/FolioStudies/Portrait/motion";
import { heroContent, projectsData } from "@/data/content";
import { calculateDetailsLayout, calculateDetailsOverflowViewports, detailsEntryOffset, measureProjectCaptions } from "@/lib/detailsLayout";
import { advanceCvSelection, advanceCvSignal, createCvSelection, cvLead, cvSignal, fitCvFilm, pointAtProject, releaseProjectFocus } from "@/lib/cvPreview";
import { calculateHeroSafeZone } from "@/lib/heroSafeZone";
import { advanceEntrance, cvFilmStyle, galleryExposure, hasCyberFrame, previewPacing, projectDirection } from "@/lib/projectGallery";
import { createProjectFrame } from "@/lib/projectFrame";
import { mobileComposition } from "@/lib/mobileComposition";
import { createProjectFlight, advanceProjectFlight, projectOffset, projectPlayback, projectPose } from "@/lib/projectFlight";
import { checkDetailsLayout, detailsLayoutViewports } from "./details-layout-contract";
import { readTextBounds } from "@/lib/textBounds";

console.log(checkDetailsLayout());

{
    const line = Object.assign(new Mesh(), {
        textRenderInfo: {
            blockBounds: [0, -1, 3, 0],
            glyphBounds: new Float32Array([0, -0.75, 1, 0.125, 1, -1.125, 2, -0.25, 2, -1, 3, 0]),
        },
    });
    assert.deepEqual(readTextBounds(line, "caption"), { minX: 0, minY: -1.125, maxX: 3, maxY: 0.125 });
    assert.deepEqual(readTextBounds(line), { minX: 0, minY: -1, maxX: 3, maxY: 0 });
}

const touchScreen = (width: number, height: number) => ({
    width, height,
    layout: calculateDetailsLayout({
        viewportWidth: width, viewportHeight: height, projectStops: "all",
        projectCaptions: true,
        device: { variant: "pick", safe: { top: 0, bottom: 0, side: 0 }, touch: true },
    }),
});

{
    const page = touchScreen(390, 844);
    for (const [hash, key] of [
        ["#experience", "experience"], ["#featured-projects", "projects"], ["#recognition", "achievements"],
        ["#what-can-i-do", "skills"], ["#education", "education"], ["#courses", "courses"], ["#about-me", "bio"],
    ] as const) {
        const target = readingTarget(page, key);
        assert.equal(linkPosition(page, hash), target);
        assert.equal(entrySurface(page, target), "section");
    }
    assert.equal(linkPosition(page, "#top"), 0);
    assert.equal(linkPosition(page, "#unrelated"), undefined);
    assert.equal(linkPosition(page, "#projects", projectsData[2].slug), readingTarget(page, "projects", 0, 2));
    for (const hash of ["#desk", "#cv"]) {
        const y = linkPosition(page, hash)!;
        const place = { url: "/" + hash, width: page.width, height: page.height, y, active: -1 };
        assert.equal(entrySurface(page, y), "studio");
        assert.equal(resumePosition(place, page, touchScreen), y);
        const rotated = touchScreen(page.height, page.width);
        assert.ok(Math.abs(resumePosition(place, rotated, touchScreen) - linkPosition(rotated, hash)!) <= 1);
    }
}

for (const [width, height] of [[320, 568], [375, 500], [390, 844], [430, 932], [744, 1133], [768, 1024],
    [820, 1180], [1024, 1366], [1180, 820], [1366, 1024]]) {
    const portrait = touchScreen(width, height);
    const rotated = touchScreen(height, width);
    const { projectStage: stage, sections, projectLineHeight } = portrait.layout;
    const rail = stage.rail;
    assert.ok(rail?.flow);
    const { span, label, focus } = rail.flow;
    const filmWidth = rail.height * railModes[featuredRail.mode].aspect;
    const captions = stage.captions;
    assert.ok(captions && captions.size < label);
    assert.deepEqual(captions.rows.map(row => row.lines.join(" ")), projectsData.map(item => item.caption));
    const captionBottom = label * CONFIG.mobile.STUDIO.VERTICAL_RAIL.TITLE + captions.height;
    assert.ok(stage.first + rail.height / 2 + captionBottom <= stage.block);
    assert.ok(filmWidth <= width && filmWidth > width * .55);
    assert.ok(stage.first + rail.height / 2 + label * 1.8 < span);
    assert.ok(stage.step >= rail.height + label * 3);
    assert.ok(sections.projects.bottomY < sections.achievements.headingY);
    const last = projectsData.length - 1;
    for (let i = 0; i <= last; i++) {
        const distance = stage.step * i - focus;
        const scroll = projectScroll(distance, stage, projectLineHeight, last, -1);
        assert.equal(scroll.offset, 0);
        assert.equal(scroll.index, i);
        const at = sections.projects.headingY + height * (CONFIG.scrollTimeline.VIEWPORTS - 1) + distance;
        const y = readingPosition(portrait, rotated, at, i)!;
        assert.equal(resumePosition({ url: "/", width, height, y: at, active: i }, rotated, touchScreen), Math.round(y));
        const next = rotated.layout.projectStage;
        const offset = y - width * (CONFIG.scrollTimeline.VIEWPORTS - 1) - rotated.layout.sections.projects.headingY;
        assert.equal(projectScroll(offset, next, rotated.layout.projectLineHeight, last, -1).index, i);
    }
    for (const deep of [false, true]) {
        const path = verticalPath(false, span / filmWidth, deep);
        const still = verticalPath(true, span / filmWidth, deep);
        const end = stage.first + focus + rail.height / 2;
        const anchor = sampleVertical(path, end / span, -.5);
        assert.ok(end - anchor.baseline * filmWidth + captionBottom < span);
        for (const t of [0, .25, .5, .75, 1]) {
            const label = sampleVertical(path, t, -.5);
            const next = stage.step - rail.height;
            const top = sampleVertical(path, t + next / span, .5);
            assert.ok(captionBottom - label.baseline * filmWidth < next - top.lift * filmWidth);
            for (const row of captions.rows) assert.ok(label.x * filmWidth + row.width < width / 2);
        }
        for (const x of [-.5, 0, .5]) {
            let previous = -Infinity;
            for (let row = 0; row <= 100; row++) {
                const t = row / 100;
                const p = sampleVertical(path, t, x);
                const y = t * span - p.lift * filmWidth;
                assert.ok(y > previous && Math.abs(p.x) <= .501);
                assert.ok(p.scale > .72 && p.scale <= 1);
                assert.ok(p.baseline <= p.lift + 1e-6);
                const flat = sampleVertical(still, t, x);
                assert.ok(flat.x === x && flat.lift === 0 && flat.scale === 1);
                previous = y;
            }
        }
        assert.equal(sampleVertical(path, .5, 0).scale, 1);
        assert.ok(sampleVertical(path, 0, 0).x < 0 && sampleVertical(path, 1, 0).x > 0);
    }
}
for (const [width, height] of [[1024, 768], [1180, 820], [1280, 720], [1366, 1024]]) {
    const { projectStage: tablet } = touchScreen(width, height).layout;
    const { projectStage: desktop } = calculateDetailsLayout({
        viewportWidth: width, viewportHeight: height, projectStops: "all",
    });
    assert.ok(tablet.rail?.flow);
    assert.ok(tablet.rail.height >= height * .5);
    assert.ok(tablet.topInset < desktop.topInset);
    assert.ok(tablet.topInset + tablet.block <= height * (1 - CONFIG.detailsCurl.RADIUS_MULT) + .001);
    assert.equal(desktop.rail?.flow, undefined);
}
assert.equal(touchScreen(844, 390).layout.projectStage.rail?.flow, undefined);
assert.equal(touchScreen(1600, 900).layout.projectStage.rail, undefined);

for (const [width, height] of [[320, 568], [390, 844], [430, 932], [568, 320], [768, 1024], [820, 1180], [1024, 420], [1024, 768], [1440, 900], [1920, 1080]]) {
    for (const layout of [touchScreen(width, height).layout, calculateDetailsLayout({ viewportWidth: width, viewportHeight: height })]) {
        const { links, runs } = layout.qualifications.education;
        const [master, bachelor] = links;
        const preview = master.appendix!;
        assert.ok(preview && !bachelor.appendix);
        assert.equal(master.label.x, bachelor.label.x);
        assert.equal(preview.x, master.label.x);
        assert.ok(preview.y + preview.height < master.action.y);
        assert.ok(preview.x + preview.width <= layout.bodyMaxWidth + .01);
        const right = preview.x + preview.width;
        const bottom = preview.y + preview.drop + preview.expanded / CONFIG.qualifications.APPENDIX.ASPECT;
        assert.ok(bottom < bachelor.heading.y);
        assert.ok(bottom <= master.action.y || bottom >= master.action.y + master.action.height - .01);
        assert.ok(preview.labelWidth + preview.size <= preview.width + .01);
        const label = width + "×" + height;
        for (const run of runs) {
            assert.ok(run.x >= 0 && run.x + run.width <= layout.bodyMaxWidth + .1, label + " " + run.text);
            if (run.y + run.size <= preview.y || run.y >= bottom || run.x >= master.label.x) continue;
            assert.ok(run.x + run.width < right - preview.expanded, label + " overlap: " + run.text);
        }
    }
}

for (const [width, height, expectedGap] of [[320, 568, 71], [390, 844, 84], [820, 1180, 106]]) {
    const { sections } = touchScreen(width, height).layout;
    assert.equal(Math.round(sections.skills.headingY - sections.achievements.bottomY), expectedGap);
    assert.equal(Math.round(sections.education.headingY - sections.skills.bottomY), expectedGap);
    assert.equal(Math.round(sections.courses.headingY - sections.education.bottomY), expectedGap);
}

{
    const { tools } = touchScreen(568, 320).layout;
    assert.ok(tools.content.every(lines => lines.every(run => run.x >= tools.pad.width)));
    assert.ok(touchScreen(320, 568).layout.tools.content.every(lines => lines[0].x === 0));
}

for (const [viewportWidth, viewportHeight] of [[1440, 900], [1920, 1080]]) {
    const { sections, usableHeight, overflow } = calculateDetailsLayout({ viewportWidth, viewportHeight, projectStops: "all" });
    const pause = sections.bio.headingY - sections.courses.bottomY;
    const gap = sections.courses.headingY - sections.education.bottomY;
    assert.ok(pause > gap && pause < usableHeight * .4);
    assert.ok(sections.courses.bottomY < overflow);
}

for (const [width, height] of detailsLayoutViewports) {
    const view = { viewportWidth: width, viewportHeight: height, projectStops: railModes[featuredRail.mode].stops };
    for (const variant of ["a", "b", "pick"] as const) {
        const safe = width < height ? { top: 47, bottom: 34, side: 0 } : { top: 0, bottom: 21, side: 47 };
        const device = { variant, safe };
        const layout = calculateDetailsLayout({ ...view, device });
        if (!layout.projectStage.compact) {
            assert.deepEqual(layout, calculateDetailsLayout(view));
            continue;
        }
        const { page, x, y, surnameX, surnameY, size, glassHeight, glassX } = studioTitle(width, height, device);
        const pose = spacePose(typeset(width, height), SPACE.signal.open[1], 1, device);
        for (const [word, left, baseline] of [[pose.first, x, y], [pose.last, surnameX, surnameY]] as const) {
            assert.ok(Math.abs(word.x - left) < .001 && Math.abs(word.y - baseline) < .001);
            assert.ok(Math.abs(word.size - size) < .001);
        }
        assert.ok(page.edge >= safe.side && page.top >= safe.top + 22 && page.bottom >= safe.bottom + 22);
        assert.ok(page.sheetTop > page.masthead + page.signature + page.quote * (1 + BYLINE.leading));
        assert.ok(glassHeight >= 48 && glassX > page.edge && glassX < width - page.edge);
        assert.equal(layout.tools.content.length, 7);
        const rail = railLayout(layout, page.content, featuredRail.mode);
        const stage = layout.projectStage;
        assert.ok(rail.compact && rail.top + rail.height + rail.em * 2 <= layout.usableHeight + 1);
        assert.equal(stage.travel, (projectsData.length - 1) * stage.step);
        assert.equal(stage.topInset, page.sheetTop);
        assert.ok(layout.sections.achievements.headingY > layout.sections.projects.bottomY);
        assert.ok(layout.contentHeight <= layout.overflow + layout.usableHeight + .001);
        assert.equal(layout.overflow / height, calculateDetailsOverflowViewports({ ...view, device }));
    }
}

for (const variant of ["a", "b", "pick"] as const) {
    const device = { variant, safe: { top: 0, side: 0, bottom: 0 } };
    const page = (width: number, height: number) => ({
        width, height, layout: calculateDetailsLayout({ viewportWidth: width, viewportHeight: height, device, projectStops: "all" }),
    });
    const phone = page(390, 844);
    const tablet = page(820, 1180);
    for (const current of [phone, tablet]) {
        const { width, height } = current;
        const before = current.layout;
        const start = height * (CONFIG.scrollTimeline.VIEWPORTS - 1);
        for (const next of [page(height, width), page(width, height - 76)]) {
            const after = next.layout;
            const offset = next.height * (CONFIG.scrollTimeline.VIEWPORTS - 1);
            for (const progress of [.25, .5, .75]) {
                const y = start + before.overflow + progress * height * CONFIG.workstation.REVEAL_VIEWPORTS;
                const target = offset + after.overflow + progress * next.height * CONFIG.workstation.REVEAL_VIEWPORTS;
                assert.ok(Math.abs(readingPosition(current, next, y)! - target) < 1);
            }
            for (const id of ["experience", "achievements", "education", "courses", "bio"] as const) {
                const y = start + before.sections[id].headingY;
                const result = readingPosition(current, next, y)!;
                const target = offset + after.sections[id].headingY;
                assert.ok(Math.abs(result - target) < 1, JSON.stringify({ variant, width, id, result, target, before: before.overflow, after: after.overflow }));
            }
            const pinned = start + before.sections.projects.headingY + before.projectStage.step * 2;
            const mapped = readingPosition(current, next, pinned, 4)!;
            assert.equal(Math.round((mapped - offset - after.sections.projects.headingY) / after.projectStage.step), width === next.width ? 2 : 4);
        }
    }
    if (variant === "pick") {
        const touch = { ...device, touch: true };
        for (const [width, height] of [[320, 568], [390, 844], [844, 390], [820, 1180], [1180, 820], [1366, 1024]]) {
            const title = studioTitle(width, height, touch);
            const { x, y, surnameX, surnameY, size, roleY, glassX, glassY, glassHeight, page } = title;
            const first = x + size * SPACE.karla.leftBearing;
            const last = surnameX + size * SPACE.karla.lastBearing;
            assert.ok(title.stacked && Math.abs(first - last) < .001);
            assert.ok(y < surnameY && surnameY < roleY);
            assert.ok(glassX > x && glassY - glassHeight / 2 - CONFIG.mobile.STUDIO.HEADER_TARGET > page.top);
            const pose = spacePose(typeset(width, height), SPACE.signal.open[1], 1, touch);
            assert.ok(Math.abs(pose.last.x - surnameX) < .001 && Math.abs(pose.last.y - surnameY) < .001);
        }
        assert.equal(studioTitle(390, 844, touch).page.studio?.variant, "a");
        assert.equal(studioTitle(820, 1180, touch).page.studio?.variant, "b");
        assert.equal(page(1180, 820).layout.projectStage.compact, false);
    }
}
for (const y of [220, 490, 610, 720, 960]) {
    for (const direction of [-1, 0, 1]) {
        assert.equal(restingScroll(y, direction, 100, 1100, 1800, "free"), undefined);
    }
}
assert.equal(restingScroll(1250, 1, 100, 1100, 1800, "free"), 1100);
assert.equal(restingScroll(1550, 1, 100, 1100, 1800, "free"), 1800);

for (const title of titles) for (const field of fields) for (const screen of screens) for (const line of lines) {
    assert.deepEqual(readEdition(["mix", title, field, screen, line].join("-")), { title, field, screen, line });
}
for (const invalid of ["mix", "constructor", "mix-space-ride-core", "mix-trace-foo-core-edit", "mix-trace-halo-core-omit-x"]) {
    assert.equal(readEdition(invalid), undefined);
}
for (const id of ["split", "sync", "fracture", "burst", "phosphor", "impulse", "tear", "eject", "recoil"]) {
    const transition = id === "split" ? "prism" : id;
    const studio = { ...readEdition("mix-trace-studio-current-omit"), transition };
    assert.deepEqual(readEdition(id), studio);
    for (const [count, cut] of [["18", "fracture"], ["81", "burst"]]) {
        const selectable = ["tear", "eject", "recoil"].includes(id);
        assert.deepEqual(readEdition(id, count), selectable ? { ...studio, cut } : studio);
    }
    assert.deepEqual(readEdition(id, ["18", "81"]), studio);
    assert.deepEqual(readEdition(id, "19"), studio);
    assert.deepEqual(readEdition(id, undefined, "pull"), id === "eject" ? { ...studio, pullback: true } : studio);
    assert.deepEqual(readEdition(id, undefined, ["pull"]), studio);
}
assert.deepEqual(readEdition("eject", "18", "pull"), { ...readEdition("eject"), cut: "fracture", pullback: true });
const clock = frameSample();
assert.equal(clock(3000, 1), SAMPLE_SECONDS);
for (let i = 1; i < SAMPLE_SECONDS * 50; i++) {
    assert.equal(clock(3000 + i * 20, 1.5), SAMPLE_SECONDS - Math.floor(i / 50));
}
assert.deepEqual(clock(3000 + SAMPLE_SECONDS * 1000, 1.25), { rate: 50, p95: 20, low: 1, high: 1.5 });
const uneven = frameSample();
let time = 0;
uneven(time, .75);
for (let i = 0; i < SAMPLE_SECONDS * 40 - 1; i++) uneven(time += i % 10 === 0 ? 70 : 20, 1);
assert.deepEqual(uneven(time + 20, 1), { rate: 40, p95: 70, low: .75, high: 1 });
assert.deepEqual(COMPOSITION.pair(CONFIG.header.FONT_SIZE), [0, .824, .472, .13, 1]);
for (const [viewportWidth, viewportHeight] of [[901, 768], [960, 600], [1024, 840], [1360, 850], [1920, 800]]) {
    const { marginX } = calculateHeroSafeZone({ viewportWidth, viewportHeight });
    const width = viewportWidth - marginX * 2;
    const em = Math.max(CONFIG.header.FONT_SIZE, COMPOSITION.metadataMin / width);
    const [, availability, theme, , contact] = COMPOSITION.pair(em);
    assert.ok((contact - availability) / em >= 13);
    assert.ok(availability > theme);
}
const edit = prefaces(afterCopy.edit);
assert.equal(bylineLines.join(" "), heroContent.subtitle);
assert.equal(bylineLines.length, BYLINE.fill.length);
for (const byline of bylineStudies) {
    assert.deepEqual(readEdition(`byline-${byline}`), { ...readEdition("eject", undefined, "pull"), byline });
}
assert.equal(readEdition("byline"), undefined);
assert.equal(readEdition("byline-unknown"), undefined);
assert.deepEqual(readEdition("frames"), { ...readEdition("byline-even"), frames: true });
assert.equal(readEdition("frames-unknown"), undefined);
assert.equal(frameIndex(null), 0);
assert.equal(frameIndex("unknown"), 0);
assert.equal(listIndex(null), 0);
assert.equal(listIndex("unknown"), 0);
const follow = createListMotion();
moveIndex(follow, 3, 0, false);
assert.equal(follow.cursor, 3);
for (const active of [0, 4, 2, 1, 3]) {
    moveIndex(follow, active, 1 / 60, false);
    assert.ok(Math.abs(follow.heights.reduce((n, x) => n + x, 0) - 1) < 1e-8);
    assert.ok(follow.cursor >= 0 && follow.cursor <= projectsData.length - 1);
    assert.ok(follow.heights.every(weight => weight >= 0 && weight <= 1));
}
const finalProject = projectsData.length - 1;
moveIndex(follow, finalProject, 0, true);
assert.equal(follow.cursor, finalProject);
assert.deepEqual(follow.heights, projectsData.map((_, index) => Number(index === finalProject)));
for (const [i, { id }] of listStudies.entries()) {
    assert.equal(listIndex(id), i);
    if (id === "plain") continue;
    for (const [width, pitch] of [[818, 56], [1326, 72], [1772, 94], [2100, 88]]) {
        const index = projectIndex(id, width, pitch, false);
        assert.ok(index.em > 0);
        assert.equal(index.data.map(row => row.intro).filter(note => note.includes("Litepaper")).length, 1);
        for (const row of index.data) {
            assert.equal((row.head + row.tail).replace(/ /g, ""), row.item.title.replace(/ /g, ""));
            const full = indexRow(index, row, 1, 0);
            assert.ok(index.inset + full.width + row.extra <= index.lane + 1e-6);
        }
        const motion = createListMotion();
        for (const active of [0, finalProject, 2, 0, 1, 3, 4, finalProject]) {
            moveIndex(motion, active, 1 / 30, false);
            let edge = -pitch / 2;
            for (const row of index.data) {
                const { y, height } = indexRow(index, row, motion.heights[row.index], motion.before[row.index]);
                assert.ok(Math.abs(y - height / 2 - edge) < 1e-6);
                edge += height;
            }
            assert.ok(Math.abs(edge + pitch / 2 - pitch * index.data.length) < 1e-6);
        }
    }
}
assert.equal(featuredRail.mode, "finite");
assert.equal(finishes[featuredRail.treatment].id, "rush");
assert.equal(featuredRail.stopped, false);
const featuredStops = projectsData.length;
assert.equal(railModes[featuredRail.mode].stops, "all");
{
    const coast = createCoast(featuredStops, true);
    const motion = coast.transport;
    motion.align(0, 0);

    motion.begin(280, 0);
    motion.pull(100, 100, 300);

    motion.end(110, true);
    coast.advance(0, 1 / 60, false);

    for (let frame = 0; frame < 120; frame++) coast.advance(0, 1 / 60, false);
    assert.equal(motion.active, 1);

    coast.focus(3);
    coast.advance(3, 1 / 60, true);
    assert.equal(motion.active, 3);

}
const bodyShader = { ...ShaderLib.basic, uniforms: {} } as WebGLProgramParametersWithUniforms;
const captionShader = { ...ShaderLib.basic, uniforms: {} } as WebGLProgramParametersWithUniforms;
applyCurlShader(bodyShader);
const captionSpine = createSpine();
const proof = typeRange();
coastInk(captionSpine, proof, 1)(captionShader);
assert.equal(captionShader.uniforms.uTitle.value, proof.box);
assert.equal(captionShader.uniforms.uCurve.value, proof.curve);
assert.equal(captionShader.uniforms.uInkDepth, captionSpine.inkDepth);
assert.equal(captionShader.uniforms.uLevel, captionSpine.level);
for (const shader of [bodyShader, captionShader]) {
    for (const key of ["uCurlFoldY", "uCurlBottomY", "uCurlRadius", "uCurlFadeStart", "uCurlFadeEndRise", "uCurlFadeEndDrop"]) {
        assert.equal(shader.uniforms[key], curlUniforms[key]);
    }
}
for (const vertex of [bodyShader.vertexShader, captionShader.vertexShader, coastVertex]) {
    assert.ok(vertex.includes(SHEET_CURL_GLSL));
    const material = vertex.replace(SHEET_CURL_GLSL, "");
    assert.match(material, /sheetCurlOffset\(/);
    assert.doesNotMatch(material, /uCurlFoldY|uCurlBottomY|uCurlFade/);
}
for (const [viewportWidth, viewportHeight] of detailsLayoutViewports) {
    const view = { viewportWidth, viewportHeight };
    const layout = calculateDetailsLayout(view);
    if (layout.projectStage.compact) {
        assert.deepEqual(calculateDetailsLayout({ ...view, projectStops: railModes[featuredRail.mode].stops }), layout);
        continue;
    }
    const width = viewportWidth - (calculateHeroSafeZone(view).marginX - layout.sideOutset) * 2;
    const sequence = calculateDetailsLayout({ ...view, projectStops: projectsData.length });
    const gap = layout.headingFontSize * CONFIG.detailsLayout.SECTION_GAP_MULT;
    const clearance = (study: typeof layout, bottom: number) => {
        const { projects, achievements } = study.sections;
        const { travel, panelHeight } = study.projectStage;
        assert.ok(bottom <= panelHeight);
        assert.ok(achievements.headingY - (projects.headingY + travel + bottom) >= gap - 1e-4);
    };
    for (const [index, { id }] of sequenceStudies.entries()) {
        assert.equal(sequenceIndex(id), index);
        if (id === "cursors") {
            const grid = cursorLayout(sequence, width);
            assert.ok(grid.narrow > 0 && grid.height > 0 && grid.wide > grid.narrow);
            assert.equal(grid.em, layout.bodyFontSize);
            clearance(sequence, grid.bottom);
            const gesture = createGesture();
            const last = gesture.panels.at(-1)!;
            for (const index of [0, 4, 2, 1, 3]) {
                for (let frame = 0; frame < 60; frame++) {
                    gesture.update(index, grid, 1 / 60, false, index, 1);
                    assert.ok(Math.abs(last.left + last.width - width) < 1e-4);
                    assert.ok(gesture.arrows.every(arrow => Number.isFinite(arrow.y) && arrow.x >= 0 && arrow.x <= width));
                    assert.ok(gesture.panels.every(p => p.height > 0 && p.width >= grid.narrow - .01));
                }
                assert.equal(gesture.panels[index].caption, 1);
            }
            gesture.update(0, grid, 1 / 60, true, 0, 1);
            assert.ok(gesture.arrows.every(arrow => !arrow.opacity));
            assert.ok(Math.abs(gesture.panels[0].width - grid.wide) < 1e-4);
            continue;
        }
        if (id === "corner") {
            const panel = cornerLayout(sequence, width, false);
            assert.ok(panel.left >= 0);
            assert.equal(panel.heading, layout.headingFontSize);
            assert.equal(panel.em, layout.bodyFontSize);
            assert.ok(panel.height > 0);
            clearance(sequence, panel.bottom);
            assert.ok(panel.rows.every(row => row.length < panel.lane));
            continue;
        }
        if (railMode(id)) {
            const projectStops = railModes[id].stops;
            const stops = projectStops === "all" ? projectsData.length : projectStops;
            const study = calculateDetailsLayout({ ...view, projectStops, projectCaptions: id === "finite" });
            const { travel, step } = study.projectStage;
            const delta = layout.projectStage.travel - travel;
            const rail = railLayout(study, width, id);
            if (id === "finite") {
                const spine = createSpine();
                const motion = createCoast(stops, true).transport;
                const half = railModes[id].aspect / (2 * (railModes[id].aspect + railModes[id].gap));
                const projected = rail.height * projectProjection / viewportWidth;
                const margin = (1 - width * projectProjection / viewportWidth) / 2;
                const captions = rail.captions;
                assert.ok(captions && captions.size < rail.em);
                assert.deepEqual(captions.rows.map(row => row.lines.join(" ")), projectsData.map(item => item.caption));
                assert.ok(captions.rows.every(row => row.lines.length === 2));
                for (const field of ["contribution", "credit"] as const) {
                    const variant = measureProjectCaptions(rail.em, false, captions.measure, field);
                    assert.deepEqual(variant.rows.map(row => row.lines.join(" ")), projectsData.map(item => item[field]));
                    assert.ok(variant.height <= captions.height);
                    assert.ok(variant.rows.every(row => row.inset + row.width <= captions.measure));
                    assert.ok(variant.rows.every(row => (row.inset > 0) === (variant.offset < 0)));
                    if (field === "contribution") assert.ok(variant.rows.every(row => row.inset === 0 && row.lines.length === 1));
                }
                assert.ok(rail.y + captions.height <= rail.bottom);
                assert.ok(rail.bottom <= study.usableHeight + 1e-4);
                assert.equal(railUnfold(-study.usableHeight, rail, study.usableHeight), 0);
                assert.ok(railUnfold(-study.usableHeight * .5, rail, study.usableHeight) > .75);
                assert.equal(railUnfold(0, rail, study.usableHeight), 1);
                assert.equal(railUnfold(travel, rail, study.usableHeight), 1);
                assert.equal(travel, step * (stops - 1));
                for (let i = 0; i < stops; i++) {
                    motion.align(i, i);
                    spine.refresh(rail, viewportWidth, motion, 1);
                    const caption = typeRange();
                    const line = captions.rows[i].width / rail.height;
                    spine.caption(caption, 0, line, rail.em / rail.height, .5 / projected);
                    assert.equal(caption.box[3], 1);
                    assert.ok(Math.abs(caption.at(0) - spine.origin(0)) < 1e-6);
                    assert.ok(.5 + spine.x(caption.at(0), 0) * projected > 0);
                    assert.ok(.5 + spine.x(caption.at(line), 0) * projected < 1);
                    assert.ok(spine.pick(spine.x(0, 0), 0, i) === 0);
                    assert.equal(spine.pick(spine.x(-1, 0), 0, i), i ? -1 : null);
                    assert.equal(spine.pick(spine.x(1, 0), 0, i), i === stops - 1 ? null : 1);
                    assert.equal(spine.pick(spine.x(.5, 0), 0, i), null);
                    if (!i) assert.ok(Math.abs(.5 + spine.x(-half, 0) * projected - margin) < .05);
                    if (i === stops - 1) assert.ok(Math.abs(.5 - spine.x(half, 0) * projected - margin) < .05);
                    if (travel) assert.equal(railExposure(i * step, step, travel, id), i);
                    assert.ok(spine.inView(i));
                    const playing = projectsData.filter((_, n) => spine.inView(n));
                    assert.ok(playing.length >= 2 && playing.length <= RAIL.coast.maxLoops);
                    for (let n = 0; n < stops; n++) {
                        const t = n - i;
                        if (spine.inView(n)) {
                            assert.ok(spine.x(t + half, 0) * projected > -.5);
                            assert.ok(spine.x(t - half, 0) * projected < .5);
                        }
                    }
                    for (const offset of [-2, -1, -.18, 0, .5, 1, 2]) {
                        const full = typeRange();
                        const clipped = typeRange();
                        const em = rail.em / rail.height;
                        spine.caption(full, offset, line, em, 1 / projected);
                        spine.caption(clipped, offset, line, em, .25 / projected);
                        assert.ok(Math.abs(full.at(0) - spine.origin(offset)) < 1e-6);
                        assert.deepEqual(clipped.box, full.box);
                        assert.deepEqual(clipped.curve, full.curve);
                        assert.equal(full.box[3], 1);
                        const start = spine.x(full.at(0), 0);
                        const span = spine.x(offset - spine.origin(0), 0) - start;
                        assert.ok(spine.x(full.at(line), 0) - start <= span * RAIL.coast.inkWidth + 1e-5);
                        const drop = captions.offset / rail.height;
                        for (let k = 0; k < 10; k++) {
                            const a = full.at(line * k / 10);
                            const b = full.at(line * (k + 1) / 10);
                            const height = spine.inkScale(a, full.box[2]);
                            const pitch = (spine.x(b, 0) - spine.x(a, 0)) * 10 / line;
                            assert.ok(pitch > height * .77 && pitch < height * 1.23);
                            const title = spine.label(a, em, full.box[2]);
                            const note = spine.label(a, em, full.box[2], drop);
                            assert.ok(Math.abs(title - note - drop * height) < 1e-6);
                        }
                    }
                }
                const curve = spine.values.slice();
                const curvature = () => {
                    let peak = 0;
                    for (let k = -30; k <= 30; k++) {
                        const t = k * .05;
                        const change = spine.x(t - .05, 2) - 2 * spine.x(t, 2) + spine.x(t + .05, 2);
                        peak = Math.max(peak, Math.abs(change));
                    }
                    return peak;
                };
                const smoothPeak = curvature();
                const left = spine.x(-half, 0);
                const right = spine.x(half, 0);
                assert.equal(spine.x(0, 2), 1);
                assert.ok(spine.x(.15, 2) < .999 && spine.x(-.15, 2) < .999);
                spine.refresh(rail, viewportWidth, motion, 1, 0, false);
                assert.ok(smoothPeak < curvature() * .6);
                assert.equal(spine.x(0, 2), 1);
                assert.equal(spine.x(-half, 0), left);
                assert.equal(spine.x(half, 0), right);
                spine.refresh(rail, viewportWidth, motion, 1);
                const height = spine.x(-2, 2);
                spine.refresh(rail, viewportWidth, motion, 1, .5);
                assert.ok(Math.abs(spine.x(-2, 2) - (height + RAIL.coast.levelScale) * .5) < 1e-5);
                spine.refresh(rail, viewportWidth, motion, 1, 1);
                for (const t of [-2, -1.5, -1, 0, .45]) {
                    assert.ok(Math.abs(spine.x(t, 1)) < 1e-6);
                    assert.ok(Math.abs(spine.x(t, 2) - RAIL.coast.levelScale) < 1e-6);
                    assert.ok(Math.abs(spine.x(t, 3)) < 1e-6);
                    assert.equal(spine.label(t, rail.em / rail.height), spine.label(0, rail.em / rail.height));
                }
                spine.refresh(rail, viewportWidth, motion, 1, 0);
                assert.deepEqual(spine.values, curve);
            }
            if (id === "coast") {
                const spine = createSpine();
                const motion = createCoast(projectsData.length).transport;
                spine.refresh(rail, viewportWidth, motion, 1);
                const x = (t: number) => .5 + spine.x(t, 0) * rail.height * projectProjection / viewportWidth;
                assert.ok(x(0) < .4 && x(-.5) > .05 && x(.5) < .64);
                assert.ok(x(1.5) < .86 && x(2.5) > 1);
                assert.ok(x(-1.5) < 0 && x(-.5) - x(-1.5) < x(.5) - x(-.5));
                for (const slot of [0, 1, 2]) {
                    assert.ok(spine.pick(spine.x(slot, 0), spine.x(slot, 1), 0) === -slot);
                    assert.ok(spine.label(spine.origin(slot), rail.em / rail.height) < 0);
                }
            }
            assert.equal(rail.em, layout.bodyFontSize);
            assert.equal(study.sections.projects.headingY, layout.sections.projects.headingY);
            assert.ok(rail.height > 0 && rail.film < width * .75);
            clearance(study, rail.y + rail.arrow / 2);
            assert.ok(Math.abs(sequence.sections.achievements.headingY - study.sections.achievements.headingY - delta) < 1e-4);
            assert.equal(travel, projectStops === "all" || layout.projectStage.travel ? step * (stops - 1) : 0);
            assert.equal(railExposure(100000, step, travel, id), travel / step);
            continue;
        }
        const panel = sequenceLayout(sequence, width, false, id);
        assert.ok(panel.em <= layout.bodyFontSize);
        assert.equal(panel.heading, layout.headingFontSize);
        assert.ok(panel.filmHeight > 0 && panel.filmWidth <= width);
        clearance(sequence, panel.bottom);
        for (const [i, row] of panel.rows.entries()) {
            const next = panel.rows[i + 1];
            assert.ok(row.x >= 0 && row.x + row.hit <= width + .001);
            assert.ok(row.text <= row.hit + .001);
            assert.equal(row.title, projectsData[i].title);
            if (panel.horizontal && next) assert.ok(next.x > row.x + row.hit);
        }
    }
    for (const { id } of listStudies) {
        const grid = sectionColumn(layout, width, id);
        assert.equal(grid.heading, layout.headingFontSize);
        assert.equal(grid.body.em, layout.bodyFontSize);
        assert.ok(Math.abs(grid.left + grid.body.inset - layout.bodyColumnOffset) < 1e-6);
        assert.equal(grid.first, layout.bodyTopOffset + layout.bodyFontSize / 2);
        assert.ok(grid.pictureX - grid.limit * .8 > grid.left + grid.body.lane);
        assert.ok(grid.pitch <= layout.projectLineHeight);
        if (id === "plain") continue;
        const index = projectIndex(id, width, grid.pitch, false, undefined, grid.body);
        assert.ok(index.em > 0 && index.em <= layout.bodyFontSize && index.em < grid.heading);
        assert.equal(index.weight, 300);
        assert.equal(index.tracking, CONFIG.detailsLayout.LETTER_SPACING);
        for (const row of index.data) for (const active of [0, .5, 1]) {
            const slot = indexRow(index, row, active, 0);
            assert.equal(slot.size, index.em);
            assert.ok(index.inset + slot.width + row.extra <= index.lane + 1e-6);
        }
    }
}
assert.equal(indexTypeChoice(null), -1);
assert.equal(indexTypeChoice("unknown"), -1);
for (let index = 0; index < MATCH.cuts.length; index++) {
    const [exit, enter] = alignment(index, index + 1);
    assert.deepEqual(alignment(index + 1, index), [enter, exit]);
    assert.ok([enter, exit].every(cue => cue.frame < MATCH.files.length && cue.at < 12 && cue.focus.every(n => n > 0 && n < 1)));
}
for (const fps of [20, 30, 60, 120]) {
    const cut = createCut();
    nextCut(cut, 1, 1 / fps, false);
    assert.equal(cut.from, 1);
    for (let i = 0; i < fps / 3; i++) nextCut(cut, 2, 1 / fps, false);
    assert.ok(cut.phase > .2 && cut.phase < .5);
    for (let i = 0; i < fps / 2; i++) nextCut(cut, 1, 1 / fps, false);
    assert.deepEqual(cut, { from: 1, to: 1, phase: 0 });
    for (let i = 0; i < fps * .61; i++) nextCut(cut, 3, 1 / fps, false);
    assert.ok(cut.phase > .6 && cut.phase < .75);
    for (let i = 0; i < fps * 1.25; i++) nextCut(cut, 4, 1 / fps, false);
    assert.deepEqual(cut, { from: 4, to: 4, phase: 0 });
    nextCut(cut, 3, 1 / fps, true);
    assert.deepEqual(cut, { from: 3, to: 3, phase: 0 });
}

assert.equal(sequenceIndex("missing"), -1);
assert.equal(railMode("toString"), false);
for (const x of [-1, -.4, 0, .4, 1]) {
    let previousArc = -Infinity;
    for (let n = -120; n <= 120; n++) {
        const at = n / 60;
        const projected = arcPoint(at, x);
        assert.ok(projected > previousArc);
        assert.ok(Math.abs(projected + arcPoint(-at, -x)) < 1e-6);
        previousArc = projected;
    }
    for (const side of [-1, 1]) {
        const joint = arcPoint(side * .5, x);
        assert.equal(arcStep(joint - side * .01, x), 0);
        assert.equal(arcStep(joint + side * .01, x), side);
        assert.equal(arcStep(arcPoint(side * 1.65, x), x), 2 * side);
    }
    for (const speed of [-1, -.5, 0, .5, 1]) {
        let last = -Infinity;
        for (let n = -120; n <= 120; n++) {
            const at = n / 60;
            const edge = foldEdge(at, x, speed);
            assert.ok(edge.offset > last);
            assert.ok(Math.abs(edge.offset + foldEdge(-at, -x, -speed).offset) < 1e-6);
            assert.ok(edge.scale > .5 && edge.scale <= 1.06);
            last = edge.offset;
        }
        assert.equal(foldStep(0, x, speed), 0);
        for (const sign of [-1, 1]) {
            assert.equal(foldStep(sign * .61, x, speed), sign);
            assert.equal(foldStep(sign * .88, x, speed), sign * 2);
            assert.equal(foldStep(sign * 1.2, x, speed), 0);
        }
    }
}
assert.equal(reel.length, projectsData.length);
assert.deepEqual(reel.map(shot => shot.plates.length), projectsData.map(item => item.slug === "galactic-reborn" ? 3 : 1));
assert.equal(railModes.tide.gap, 0);
assert.ok(RAIL.tide.neck + railModes.tide.depth < 1);
for (const shot of reel) {
    const joined = shot.plates.map(joinPlate);
    const area = joined.reduce((sum, { box: [, , w, h] }) => sum + w * h, 0);
    assert.ok(Math.abs(area - 1) < 1e-6);
    for (const [i, { box: [x, y, w, h] }] of joined.entries()) {
        assert.ok(x >= 0 && y >= 0 && x + w <= 1.001 && y + h <= 1.001);
        for (const { box: [left, top, width, height] } of joined.slice(0, i)) {
            assert.ok(left >= x + w || top >= y + h || x >= left + width || y >= top + height);
        }
    }
    for (const { box: [x, y, w, h] } of shot.plates) {
        assert.ok(w > 0 && h > 0 && x >= 0 && y >= 0 && x + w <= 1.001 && y + h <= 1.001);
    }
}
assert.equal(focusEasing(0), 0);
assert.equal(focusEasing(1), 1);
assert.equal(focusTravel(400, 900), focusTravel(-400, 900));
assert.ok(focusTravel(50, 900) < focusTravel(900, 900));
assert.equal(focusTravel(7000, 900), CONFIG.scrollTimeline.FOCUS.MAX_SECONDS);
assert.equal(sectionEasing(0), 0);
assert.equal(sectionEasing(1), 1);
assert.equal(sectionTravel(-1800, 900), sectionTravel(-1200, 600));
assert.ok(sectionTravel(-900, 900) > focusTravel(-900, 900));
assert.ok(sectionTravel(-900, 900) < sectionTravel(-4500, 900));
for (let frame = 1; frame <= 60; frame++) {
    assert.ok(sectionEasing(frame / 60) > sectionEasing((frame - 1) / 60));
}
for (const hz of [20, 30, 60, 120]) {
    const finite = createCoast(featuredStops, true);
    const bounded = finite.transport;
    const last = featuredStops - 1;
    const settle = (phase: number, expected: number, reduced = false) => {
        for (let i = 0; i < 2 * hz; i++) {
            finite.advance(phase, 1 / hz, reduced, phase * 300);
            assert.ok(bounded.position >= 0 && bounded.position <= last);
        }
        assert.ok(Math.abs(bounded.position - expected) < .0001);
        assert.equal(bounded.active, expected);
        assert.ok(Math.abs(bounded.speed) < .0001);
    };
    settle(0, 0);
    finite.focus(1);
    finite.advance(0, 1 / hz, false, 0, false, 1);
    assert.ok(bounded.position > 0 && bounded.position < 1);
    finite.focus(last);
    finite.advance(.15, 1 / hz, false, 45, false, last);
    const inFlight = bounded.position;
    finite.focus(0);
    assert.equal(bounded.position, inFlight);
    settle(0, 0);
    finite.focus(2);
    finite.advance(2, 1 / hz, true);
    assert.equal(bounded.position, 2);
    finite.hold(-1);
    settle(0, 0);
    assert.equal(finite.step(-1), 0);
    bounded.wheel(-1200, 600);
    settle(0, 0);
    for (const phase of [.17, .37, .49, .51, .73, 1.29, 1.52, 2.44, 3.8, 3.27, 2.55, .82, .18]) {
        settle(phase, Math.round(phase));
    }
    settle(.65, 1);
    for (let frame = 1; frame <= hz; frame++) {
        const before = bounded.position;
        const phase = .65 + frame / hz;
        finite.advance(phase, 1 / hz, false, phase * 300);
        assert.ok(bounded.position >= before - 1e-5, "Resuming a snapped strip follows the scroll direction");
    }
    settle(1.65, 2);
    settle(1.35, 1);
    for (let frame = 1; frame <= hz; frame++) {
        const before = bounded.position;
        const phase = 1.35 - frame / hz;
        finite.advance(phase, 1 / hz, false, phase * 300);
        assert.ok(bounded.position <= before + 1e-5);
    }
    settle(.35, 0);
    settle(0, 0);
    for (const goal of [.5, .502, 1.51]) {
        bounded.align(0, 0);
        for (let frame = 0; frame < 2 * hz; frame++) {
            const phase = goal * pageScrollEasing(frame / (hz * CONFIG.scrollTimeline.LENIS_DURATION));
            const before = bounded.position;
            finite.advance(phase, 1 / hz, false, phase * 300, false, goal);
            assert.ok(bounded.position >= before - 1e-5, "A decelerating scroll resolves its final midpoint only once");
        }
        assert.equal(bounded.active, Math.round(goal));
    }
    bounded.align(0, 0);
    for (let frame = 0; frame < 3 * hz; frame++) {
        const phase = frame * .08 / hz;
        finite.advance(phase, 1 / hz, false, phase * 300);
    }
    assert.ok(bounded.position > .2, "Slow continuous movement does not trigger a snap");
    settle(0, 0);
    for (let i = 1; i <= last; i++) settle(i, i);
    assert.equal(finite.step(1, last), last);
    bounded.wheel(1200, 600);
    settle(last, last);
    for (let i = last - 1; i >= 0; i--) settle(i, i);
    bounded.begin(750, 0);
    assert.ok(bounded.pull(150, 500, 600));
    assert.ok(bounded.end(1300));
    settle(0, 1);
    bounded.wheel(600, 600);
    settle(0, 2);
    settle(last, last);
    bounded.begin(120, 0);
    assert.ok(bounded.pull(4120, 500, 600));
    assert.ok(bounded.end(600));
    settle(last, 0);
    finite.suspend();
    settle(last, last, true);
    settle(0, 0, true);
    assert.equal(bounded.bend, 0);
}
for (const hz of [20, 30, 60, 120]) {
    const current = createCoast(15);
    const t = current.transport;
    const run = (phase: number, y: number, hold = false, reduce = false) => {
        for (let i = 0; i < hz; i++) current.advance(phase, 1 / hz, reduce, y, hold);
    };
    run(0, 0);
    assert.ok(t.speed > 0 && t.speed <= RAIL.coast.velocity);
    current.inspect(0, 0, 0);
    current.inspect(2, 1, 0);
    run(0, 0);
    assert.ok(t.speed > .03 && current.inspecting === -1);
    current.inspect(21, 12, 0);
    run(0, 0);
    assert.ok(t.speed < .001);
    assert.equal(current.inspecting, 0);
    current.leave();
    run(0, 0);
    assert.ok(t.speed > .03);
    current.inspect(21, 12, 1);
    run(0, 0);
    assert.equal(current.inspecting, -1);
    assert.ok(t.speed < .001);
    current.inspect(15, 11, 1, true);
    run(0, 0);
    assert.equal(current.inspecting, 1);
    for (let n = 1; n <= 2; n++) {
        const path = new Set<number>();
        for (let i = 1; i <= hz; i++) {
            const v = n - 1 + i / hz;
            path.add(current.advance(v, 1 / hz, false, v * 300));
            assert.ok(t.speed > 0);
        }
        assert.deepEqual([...path], [n - 1, n]);
        assert.equal(current.inspecting, -1);
    }
    run(2, 650);
    assert.equal(t.active, 2);
    assert.ok(t.speed > 0);
    const leave = t.position;
    current.suspend();
    run(2, 630);
    assert.ok(t.position < leave && t.speed < 0);
    for (let n = 2; n > 0; n--) {
        for (let i = 1; i <= hz; i++) {
            const v = n - i / hz;
            current.advance(v, 1 / hz, false, 300 * v);
        }
        assert.equal(t.active, n - 1);
    }
    run(0, -180);
    assert.ok(t.speed < 0);
    run(0, -180, true);
    assert.ok(Math.abs(t.speed) < .001);
    t.step(-1);
    run(0, -180, true);
    assert.equal(t.active, 14);
    t.begin(320, 0);
    assert.ok(t.pull(910, 650, 600));
    assert.ok(t.end(1200));
    run(0, -180, true);
    assert.equal(t.active, 0);
    t.wheel(650, 720);
    run(0, -180, true);
    assert.equal(t.active, 14);
    t.clear();
    run(0, 0, false, true);
    run(2, 600, false, true);
    assert.equal(t.position, 2);
    assert.equal(t.bend, 0);
    assert.equal(t.speed, 0);
    assert.ok(Math.abs(coastOffset(0, 14, 15) + 1) < 1e-6);
    t.align(2, 1);
    run(1, 300, true);
    assert.equal(t.active, 2);
    current.hold(2);
    for (const to of [3, 4, 5]) {
        assert.equal(current.step(1, current.tabStop), to);
        current.hold(to);
        assert.equal(current.tabStop, to);
        assert.ok(current.focusing);
    }
    run(1, 300);
    assert.equal(t.active, 5);
    assert.equal(current.focusing, false);
    assert.equal(current.step(-1, 0), 14);
    current.hold(14);
    run(1, 300);
    assert.equal(t.active, 14);
    assert.equal(current.step(1, 14), 0);
    current.hold(-1);
    run(1, 300, true);
    assert.equal(current.tabStop, 0);
    t.align(0, 0);
    t.begin(320, 0);
    run(0, 0);
    assert.equal(t.position, 0);
    assert.equal(t.pull(322, 20, 600), false);
    run(1, 300);
    assert.equal(t.active, 1);
    assert.equal(t.end(1100, true), false);
    t.begin(322, 1250);
    assert.ok(t.pull(722, 1480, 600));
    run(2, 600);
    assert.ok(t.end(2500));
    run(2, 600, true);
    assert.equal(t.active, 2);
    const forward = createInversion();
    const reverse = createInversion();
    const frame = 1 / hz;
    for (let n = 0; n < hz; n++) assert.equal(forward.update(1.75, frame, false), 0);
    for (let n = 0; n < hz; n++) {
        assert.equal(forward.update(5, frame, false), reverse.update(-5, frame, false));
    }
    assert.equal(reverse.update(-5, frame, false), 1);
    assert.equal(reverse.update(-5, frame, true), 0);
    let blend = 1;
    for (let n = 0; n < hz; n++) {
        const next = forward.update(0, frame, false);
        assert.ok(next >= 0 && next <= blend);
        blend = next;
    }
    assert.equal(blend, 0);
    const turn = createTurn();
    const cursor = createCvSelection();
    for (const index of [0, 3, 1, 4, 2, 0]) {
        cursor.active = index;
        for (let n = 0; n < hz * 2; n++) {
            advance(turn, cursor, index, 1 / hz, false);
            assert.ok(turn.phase >= 0 && turn.phase <= 1);
        }
        assert.equal(turn.phase < .5 ? turn.left : turn.right, index);
    }
    cursor.active = 4;
    advance(turn, cursor, 0, 1 / hz, true);
    assert.equal(turn.left, cursor.active);
    assert.equal(turn.phase, 0);
    const film = createTransport(15);
    const settle = (p: number) => {
        for (let i = 0; i < 2 * hz; i++) film.update(p, 1 / hz, false);
        assert.equal(film.bend, 0);
        return film.active;
    };
    assert.equal(settle(0), 0);
    assert.equal(settle(2), 2);
    film.step(1);
    assert.equal(settle(0), 3);
    film.step(-4);
    assert.equal(settle(2), 14);
    assert.equal(railOffset(0, film.position, 15), 1);
    film.begin(600, 500);
    assert.ok(film.pull(0, 900, 600));
    assert.ok(film.end(1100));
    assert.equal(settle(1), 0);
    film.wheel(540, 800);
    assert.equal(settle(1), 1);
    assert.equal(settle(1.02), 1);
    assert.equal(settle(2), 2);
    film.step(5);
    assert.equal(settle(2), 7);
    assert.equal(settle(1), 6);
    assert.equal(settle(0), 5);
    film.begin(600, 1500);
    assert.ok(film.pull(0, 1900, 600));
    assert.ok(film.end(2100));
    assert.equal(settle(0), 6);
    assert.equal(settle(1), 7);
    film.clear();
    assert.equal(film.update(2, 1 / hz, true), 2);
    film.step(-1);
    assert.equal(film.update(0, 1 / hz, true), 1);
    assert.equal(film.bend, 0);
}
for (const fps of [20, 30, 60, 120]) {
    const motion = createTravel();
    const selection = createCvSelection();
    selection.active = 0;
    travel(motion, selection, 0, 1 / fps, false);
    for (const target of [1, 4, 3, 0]) {
        selection.active = target;
        const sign = Math.sign(target - motion.position);
        for (let frame = 0; frame < fps; frame++) {
            const prev = motion.position;
            travel(motion, selection, target, 1 / fps, false);
            assert.ok((motion.position - prev) * sign >= 0 && (target - motion.position) * sign >= 0);
            assert.ok(Math.abs(motion.phase) <= 1);
        }
        assert.equal(motion.position, target);
    }
    pointAtProject(selection, 3, true);
    travel(motion, selection, 0, 1 / fps, false);
    assert.equal(motion.position, 3);
    pointAtProject(selection, 1, false);
    travel(motion, selection, 0, 1 / fps, true);
    assert.equal(motion.position, 1);
}
for (const [choice, { id, setting }] of indexTypes.entries()) {
    assert.equal(indexTypeChoice(id), choice);
    for (const [width, pitch] of [[818, 56], [1326, 72], [1772, 94], [2100, 88]]) {
        const index = projectIndex("point", width, pitch, false, setting);
        assert.equal(index.weight, setting?.weight ?? 800);
        assert.equal(index.data.filter(row => row.intro.includes("Litepaper")).length, 1);
        for (const row of index.data) {
            assert.equal(row.head, row.item.title);
            assert.equal(row.detail.includes(row.year), index.paired);
            for (const active of [0, .5, 1]) {
                const slot = indexRow(index, row, active, 0);
                assert.equal(slot.y, row.index * pitch);
                assert.equal(slot.height, pitch);
                assert.ok(index.inset + slot.width + row.extra <= index.lane + 1e-6);
                assert.ok(slot.extraX + row.extra - index.gap <= index.lane + 1e-6);
            }
        }
    }
}
assert.equal(scaleChoice(null), -1);
assert.equal(scaleChoice("unknown"), -1);
for (const [choice, { id, setting }] of scaleStudies.entries()) {
    assert.equal(scaleChoice(id), choice);
    for (const [width, heading, pitch] of [[818, 26, 56], [1326, 40, 72], [1772, 53, 94], [2100, 63, 53]]) {
        const first = heading * CONFIG.detailsLayout.PROJECT_HEADROOM + pitch / 2;
        const column = projectSpacing(first, pitch, heading, setting);
        for (const style of ["point", "splice"] as const) {
            const index = projectIndex(style, width, column.pitch, false, column.type);
            if (choice > 0) {
                assert.equal(column.heading, heading);
                assert.ok(column.heading > index.em);
                assert.ok(column.first - column.pitch / 2 > column.heading);
                assert.ok(column.first + column.pitch * 4.5 <= first + pitch * 4.5 + 1e-6);
            }
            for (const row of index.data) {
                for (const active of [0, .5, 1]) {
                    const slot = indexRow(index, row, active, 0);
                    assert.ok(index.inset + slot.width + row.extra <= index.lane + 1e-6);
                    assert.equal(slot.height, column.pitch);
                }
            }
        }
    }
}
assert.equal(profileIndex("unknown"), 0);
assert.equal(profileIndex(null), 0);
for (const [i, { id }] of profileStudies.entries()) {
    assert.equal(profileIndex(id), i);
    assert.equal(profileIndex(id, -1), (i + profileStudies.length - 1) % profileStudies.length);
    assert.equal(profileIndex(id, 1), (i + 1) % profileStudies.length);
}
const fit = createProfileFit();
for (const { setting } of scaleStudies) {
    const column = projectLane(setting);
    for (const room of [1 / PROJECTION.head.maxWidth, 2.47, 2.95, 4.12]) {
        for (const focus of [0, .35, 1]) {
            for (const x of [-1, 0, 1]) {
                fitProfile(fit, room, focus, x, column);
                const half = fit.span / 2;
                const height = closeProfile.scale / (1 - fit.depth);
                assert.ok(fit.span > .5 && fit.depth > 0 && fit.depth + 1 / closeProfile.distance < 1);
                assert.ok(PROJECTION.head.x + (fit.left - half) / room > column);
                assert.ok(PROJECTION.head.x + (fit.center + height * closeProfile.extent) / room < 1);
                assert.ok(fit.left + half < fit.center && fit.left + half > fit.center - height * closeProfile.extent);
                assert.ok(Math.abs(fit.left) + half < closeProfile.plateWidth / 2);
            }
        }
    }
}
const inspectFilm = lensInspection();
assert.equal(inspectFilm(0, 0, 0, 0, 0, 1), 0);
assert.equal(inspectFilm(0, 0, 0, 0, .1, 1), 0);
assert.equal(inspectFilm(0, .01, 0, 0, .1, 1), 1);
assert.equal(inspectFilm(0, .01, 0, 0, .1, 1), 1);
assert.equal(inspectFilm(1, .01, 0, 0, .1, 1), 0);
assert.equal(inspectFilm(1, -.4, 0, -.62, 0, 1), 0);
assert.equal(inspectFilm(1, 0, 0, 0, 0, 1), 1);
assert.equal(inspectFilm(-1, .1, 0, 0, 0, 1), 0);
assert.equal(new Set(frameStudies.map(study => study.id)).size, frameStudies.length);
for (const [i, { id }] of frameStudies.entries()) {
    assert.equal(frameIndex(id), i);
    assert.equal(frameIndex(id, -1), (i + frameStudies.length - 1) % frameStudies.length);
    assert.equal(frameIndex(id, 1), (i + 1) % frameStudies.length);
    assert.equal(frameIndex(frameStudies[frameIndex(id, 1)].id, -1), i);
}
const originalGap = bylineGap("original", 131.3, 20.1);
assert.ok(Math.abs(originalGap - bylineGap("even", 131.3, 20.1) - 8) < .25);
assert.ok(Math.abs(originalGap - bylineGap("close", 131.3, 20.1) - 22) < .25);
assert.equal(bylineOpacity(0, 0), 0);
assert.equal(bylineOpacity(1, 0), 1);
assert.equal(bylineOpacity(1, .25), 0);
assert.equal(bylineInk(0, 0), 0);
assert.equal(bylineInk(1, 1), 1);
for (let frame = 1; frame <= 200; frame++) {
    const now = frame / 200;
    const previous = (frame - 1) / 200;
    assert.ok(bylineOpacity(now, 0) >= bylineOpacity(previous, 0));
    assert.ok(bylineOpacity(1, now) <= bylineOpacity(1, previous));
    assert.ok(bylineInk(0, now) >= bylineInk(1, now));
    for (const i of bylineLines.keys()) assert.ok(bylineInk(i, now) >= bylineInk(i, previous));
}
const original = [lead, pause, carried, ...quoteStudies.map(quoteMeasure)];
for (const study of quoteStudies) {
    assert.deepEqual(readEdition(`read-${study}`), { ...readEdition("eject", undefined, "pull"), quote: study });
    const { breaks, hold, from, to } = QUOTE[study];
    let previousTop = Infinity;
    for (let frame = 0; frame <= 200; frame++) {
        const progress = Math.min(1, frame / 100);
        const distance = quoteDistance(progress, Math.max(frame - 100, 0) / 100);
        const top = -distance - quoteLift(study, progress, distance);
        assert.ok(top <= previousTop);
        previousTop = top;
        const fills = Array.from({ length: breaks.length + 1 }, (_, i) => quoteInk(study, i, distance));
        assert.ok(fills.every((value, i) => value >= 0 && value <= (fills[i - 1] ?? 1)));
        if (distance <= from) assert.ok(fills.every(value => value === 0));
        if (distance >= to) assert.ok(fills.every(value => value === 1));
    }
    assert.equal(quoteLift(study, 1, 1), -hold);
}
assert.equal(readEdition("read-missing"), undefined);
for (const [viewportWidth, viewportHeight] of detailsLayoutViewports) {
    const input = { viewportWidth, viewportHeight };
    const base = calculateDetailsLayout(input);
    for (const preface of [...original, edit.lead, edit.pause, edit.carried]) {
        const layout = calculateDetailsLayout({ ...input, preface });
        if (mobileComposition(viewportWidth, viewportHeight).compact) {
            assert.deepEqual(layout, base);
            continue;
        }
        const intro = layout.preface;
        assert.ok(intro && intro.em > 0 && intro.top >= 0);
        assert.equal(intro.lines.join(" "), original.includes(preface) ? heroContent.subtitle : afterCopy.edit.pair.join(" "));
        assert.ok(intro.top + intro.line * intro.lines.length <= intro.height);
        assert.equal(layout.sections.experience.headingY, intro.height);
        assert.ok(Math.abs(layout.sections.skills.headingY - base.sections.skills.headingY - intro.height) < 1e-6);
        assert.deepEqual(layout.projectStage, base.projectStage);
        assert.ok(Math.abs(layout.sections.projects.headingY - base.sections.projects.headingY - intro.height) < 1e-6);
        assert.ok(Math.abs(calculateDetailsOverflowViewports({ ...input, preface }) * viewportHeight - layout.overflow) < 1e-6);
    }
}

assert.equal(projectDirection("?gallery=c#unknown"), null);
assert.equal(projectDirection("?gallery=toString"), null);
assert.equal(projectDirection("?motion=spiral"), null);
assert.equal(projectDirection("?gallery=b&pace=edit"), "b");
assert.equal(projectDirection("?gallery=cv"), "cv");
assert.equal(cvFilmStyle("?gallery=cv"), "glass");
assert.equal(cvFilmStyle("?gallery=cv&edge=echo"), "echo");
assert.equal(cvFilmStyle("?gallery=cv&edge=unknown"), "glass");
assert.equal(cvFilmStyle("?gallery=cv&edge=echo&frame=cyber"), "cyber");
assert.equal(cvFilmStyle("?gallery=b&edge=echo"), null);
assert.equal(cvFilmStyle("?edge=echo"), null);
assert.equal(hasCyberFrame("?gallery=cv&frame=cyber"), true);
for (const query of ["", "?frame=cyber", "?gallery=cv", "?gallery=c&frame=cyber", "?gallery=cv&frame=other"]) {
    assert.equal(hasCyberFrame(query), false);
}
let portraitViewports = 0;
for (const [viewportWidth, viewportHeight] of detailsLayoutViewports) {
    const input = { viewportWidth, viewportHeight };
    const original = calculateDetailsLayout(input);
    const layout = calculateDetailsLayout({ ...input, cvProjects: true });
    if (mobileComposition(viewportWidth, viewportHeight).compact) {
        assert.deepEqual(layout, original);
        continue;
    }
    const { projectStage: stage, sections, projectLineHeight: pitch } = layout;
    const { projects } = layout.sectionLines;
    assert.equal(projects.length, projectsData.length);
    assert.equal(projects.at(-1), "Gears of War Edits");
    assert.equal(projects[1], "Galactic Reborn + Litepaper");
    assert.equal(projects.filter(label => label.includes("Litepaper")).length, 1);
    assert.equal(stage.travel, 0);
    assert.ok(stage.previewWidth > 0);
    const { TARGET_BASE_Y_MULT, SECTION_TRAVEL_MULT } = CONFIG.detailsLayout;
    for (const t of [0, .6, .99, 1]) {
        const previous = viewportHeight * (-SECTION_TRAVEL_MULT + t * (SECTION_TRAVEL_MULT + TARGET_BASE_Y_MULT));
        assert.ok(Math.abs(TARGET_BASE_Y_MULT * viewportHeight - detailsEntryOffset(viewportHeight, t) - previous) < 1e-6);
    }
    const { RADIUS_MULT, MAX_ANGLE } = CONFIG.detailsCurl;
    const bottom = viewportHeight * (1 - RADIUS_MULT * Math.sin(MAX_ANGLE)) - stage.topInset - sections.projects.headingY;
    const filmHeight = stage.previewWidth / CONFIG.projectPreview.ASPECT;
    const first = fitCvFilm(stage, stage.previewTop - filmHeight / 2, filmHeight, -sections.projects.headingY, bottom);
    assert.ok(first.top + sections.projects.headingY >= sections.experience.bottomY - 1e-6);
    if (viewportHeight >= 540) {
        const entry = cvSignal();
        advanceCvSignal(entry, 0, first.room / stage.fontSize, 1 / 60, false);
        assert.equal(entry.visible, true, `First project fits when the hero settles at ${viewportWidth} × ${viewportHeight}`);
        assert.ok(first.top + filmHeight <= bottom);
    }
    for (const scale of [1, CONFIG.cvProjects.HUD.MEDIA_WIDTH / CONFIG.projectOrbit.HUD.MEDIA_SCALE]) {
        const height = stage.previewWidth * scale / CONFIG.projectPreview.ASPECT;
        const end = sections.achievements.headingY - sections.projects.headingY;
        const natural = stage.previewTop - height / 2;
        assert.equal(fitCvFilm(stage, natural, height, -pitch, end + pitch).top, natural);
        for (const fold of [0, pitch / 2, pitch, stage.block]) {
            const { top, room } = fitCvFilm(stage, natural, height, fold, fold + viewportHeight);
            const signal = cvSignal();
            advanceCvSignal(signal, 4, room / stage.fontSize, 1 / 60, false);
            if (signal.visible) {
                assert.ok(top > fold && top + height <= end - layout.bodyLineHeight + 1e-6);
            } else {
                assert.ok(room < stage.fontSize);
            }
        }
    }
    assert.deepEqual(sections.experience, original.sections.experience);
    assert.ok(Math.abs((sections.skills.headingY - sections.achievements.bottomY) - (sections.education.headingY - sections.skills.bottomY)) < 1e-6);
    assert.equal(sections.projects.headingY, original.sections.projects.headingY);
    assert.ok(sections.projects.headingY > sections.experience.bottomY);
    assert.ok(sections.projects.bodyY + pitch * (projects.length - 1) < sections.achievements.headingY);
    assert.ok(stage.previewX - stage.previewWidth * .5 > layout.bodyColumnOffset + stage.rowWidth
        + layout.bodyFontSize * CONFIG.cvProjects.ACTIVE_OFFSET);
    assert.ok(Math.abs(cvLead(stage, viewportHeight) + stage.topInset + stage.first
        - viewportHeight * CONFIG.cvProjects.READING_LINE) < 1e-6);
    assert.ok(Math.abs(calculateDetailsOverflowViewports({ ...input, cvProjects: true }) * viewportHeight - layout.overflow) < 1e-6);
    const portrait = calculateDetailsLayout({ ...input, cvProjects: true, portrait: PORTRAIT });
    if (!portrait.portrait) continue;
    portraitViewports++;
    const last = stage.first + (stage.rows - 1) * pitch;
    const next = sections.achievements.headingY - sections.projects.headingY;
    let develop = 0;
    for (let row = -1; row <= 4; row += .0625) {
        const fold = last + row * pitch;
        const fit = fitCvFilm(stage, stage.previewTop - filmHeight / 2, filmHeight, fold, fold + viewportHeight);
        const frame = portraitFrame(portrait, viewportHeight, {
            fold, top: fit.top, x: stage.previewX, origin: fold + viewportHeight / 2 - stage.topInset,
            scale: Math.max(0, Math.min(1, 1 + fit.room / filmHeight)),
        });
        assert.ok(frame && frame.width > 0 && frame.height > 0);
        if (row <= -.5) assert.equal(frame.turn, 0);
        if (row <= 0) assert.equal(frame.develop, 0);
        assert.ok(frame.develop >= develop);
        develop = frame.develop;
        if (frame.y + frame.height / 2 > next) {
            assert.ok(frame.x - frame.width / 2 > portrait.portrait.copyRight);
        }
    }
    assert.equal(develop, 1);
    const rest = stage.topInset + portrait.bioImageY - portrait.overflow;
    let previous = Infinity;
    let lift = 0;
    for (let heading = viewportHeight; heading > rest; heading -= 2) {
        const lead = portraitCopyLead(portrait, viewportHeight, heading, stage.topInset);
        const adjusted = heading - lead;
        assert.ok(adjusted <= previous && adjusted >= rest);
        previous = adjusted;
        lift = Math.max(lift, lead);
    }
    assert.ok(lift > 0);
    assert.equal(portraitCopyLead(portrait, viewportHeight, rest, stage.topInset), 0);
}
assert.ok(portraitViewports > 0);

for (const fps of [24, 60, 120]) {
    const signal = cvSignal();
    const tick = (index: number, room = 1) =>
        advanceCvSignal(signal, index, room, 1 / fps, false);
    assert.deepEqual(tick(0), { scale: CONFIG.cvProjects.SCALE_FROM, reveal: 0, glitch: 1 });
    for (let i = 0; i < fps; i++) tick(0);
    assert.deepEqual(tick(0), { scale: 1, reveal: 1, glitch: 0 });
    assert.equal(tick(1).glitch, 1);
    let impulse = 1;
    for (let i = 0; i < fps; i++) {
        const { glitch } = tick(1);
        assert.ok(glitch <= impulse);
        impulse = glitch;
    }
    assert.equal(impulse, 0);
    tick(1, -.05);
    assert.equal(signal.visible, false);
    tick(1, .01);
    assert.equal(signal.visible, false);
    assert.equal(tick(1).glitch, 1);
    assert.equal(tick(1, -2).reveal, 0);
    assert.deepEqual(advanceCvSignal(signal, 4, 1, 1 / fps, true), { scale: 1, reveal: 1, glitch: 0 });

    const reversal = cvSignal();
    const turn = (room: number) => advanceCvSignal(reversal, 0, room, 1 / fps, false);
    turn(1);
    for (let i = 0; i < fps * .07; i++) turn(1);
    const partial = reversal.reveal;
    assert.ok(partial > 0 && partial < 1);
    assert.equal(turn(-.1).reveal, partial);
    for (let i = 0; i < fps * .04; i++) turn(-.1);
    const remaining = reversal.reveal;
    assert.ok(remaining > 0 && remaining < partial);
    assert.equal(turn(1).reveal, remaining);
    assert.equal(turn(-2).reveal, 0);
    assert.equal(turn(.01).reveal, 0);

    const nav = createCvSelection();
    const update = (row: number) => advanceCvSelection(nav, row, projectsData.length, 1 / fps);
    const settle = (row: number) => {
        for (let i = 0; i < fps; i++) update(row);
        return nav.active;
    };
    assert.equal(update(-2), 0);
    for (const index of [1, 2, 3, 4, 3, 2, 1, 0]) assert.equal(settle(index), index);
    assert.equal(settle(.52), 0);
    assert.equal(settle(.62), 1);
    assert.equal(settle(.48), 1);
    assert.equal(pointAtProject(nav, 4, false), 4);
    assert.equal(settle(.5), 4);
    assert.equal(settle(.5), 4);
    assert.equal(settle(1.12), 1);
    assert.equal(pointAtProject(nav, 0, true), 0);
    assert.equal(settle(3), 0);
    releaseProjectFocus(nav);
    assert.equal(settle(3.1), 0);
    assert.equal(settle(4), 4);
    for (const crossed of [3, 2, 1, 0]) assert.equal(update(crossed), 4);
    assert.equal(settle(0), 0);
}

assert.equal(galleryExposure(850, 400, 250, 800), 0);
assert.equal(galleryExposure(50, 400, 250, 800), .5);
assert.equal(galleryExposure(700, 400, 250, 800), .25);
for (const signal of [false, true]) {
    const visible = signal ? CONFIG.projectGallery.SIGNAL_VISIBLE : CONFIG.projectGallery.ENTER_VISIBLE;
    assert.equal(advanceEntrance(0, visible - .01, 1, false, signal), 0);
    assert.equal(advanceEntrance(0, visible, 1 / 60, true, signal), 1);
    assert.equal(advanceEntrance(1, 0, 1 / 60, false, signal), 0);
    for (const fps of [30, 60, 120]) {
        let t = advanceEntrance(0, visible, 1 / fps, false, signal);
        assert.ok(t > 0 && t < 1);
        for (let i = 1; i <= Math.ceil(CONFIG.projectGallery.ARRIVAL * fps); i++) {
            t = advanceEntrance(t, visible / 2, 1 / fps, false, signal);
        }
        assert.equal(t, 1, "A visible film finishes opening even when the scroll pauses or reverses");
    }
}

assert.equal(previewPacing("?pace=edit"), false);
assert.equal(previewPacing("?gallery=b&pace=edit"), true);
for (const [viewportWidth, viewportHeight] of [[1280, 800], [1920, 1080], [1024, 560], [920, 740]]) {
    const input = { viewportWidth, viewportHeight };
    const original = calculateDetailsLayout(input);
    const edited = { ...input, editedPacing: true };
    const layout = calculateDetailsLayout(edited);
    assert.deepEqual(layout.sections.projects, original.sections.projects);
    assert.deepEqual(layout.sections.courses, original.sections.courses);
    assert.ok(layout.sections.bio.headingY < original.sections.bio.headingY);
    assert.ok(layout.sections.bio.headingY >= layout.sections.courses.bottomY + viewportHeight * CONFIG.projectGallery.BIO_GAP - .01);
    assert.ok(layout.contentHeight <= layout.overflow + layout.usableHeight + 1e-6);
    assert.ok(Math.abs(calculateDetailsOverflowViewports(edited) * viewportHeight - layout.overflow) < 1e-6);
}

const frame = createProjectFrame(1);
frame.computeBoundingBox();
const span = frame.boundingBox!.getSize(new Vector3());
const { LIP, DEPTH } = CONFIG.projectFlight;
assert.ok(Math.abs(span.x - 1 - 2 * LIP) < 1e-6);
assert.ok(Math.abs(span.y - 1 / CONFIG.projectPreview.ASPECT - 2 * LIP) < 1e-6);
assert.ok(Math.abs(span.z - DEPTH) < 1e-6 && frame.boundingBox!.max.z <= 0);
for (let i = 0; i < frame.attributes.normal.count; i++) {
    const n = new Vector3().fromBufferAttribute(frame.attributes.normal, i);
    assert.ok(Math.abs(n.length() - 1) < 1e-5, "The rounded edge has valid normals around its entire perimeter");
}
frame.dispose();

const last = projectsData.length - 1;
for (const hz of [24, 60, 120]) {
    const flight = createProjectFlight();
    const tick = (index: number, progress: number, manual = false, reduced = false) =>
        advanceProjectFlight(flight, index, progress, manual, reduced, 1 / hz);

    tick(0, 0);
    for (const direction of [1, -1]) {
        const start = direction === 1 ? 0 : last;
        for (let frame = 0; frame < hz; frame++) tick(start, start);
        assert.equal(flight.focus, start);
        for (let frame = 1; frame <= hz * last; frame++) {
            const progress = direction === 1 ? frame / hz : last - frame / hz;
            const before = flight.focus;
            tick(Math.round(progress), progress);
            assert.ok((flight.focus - before) * direction >= -1e-5, "Camera follows a continuous scroll without reversal");
            assert.ok(flight.focus >= 0 && flight.focus <= last);
        }
    }

    for (let frame = 0; frame < hz; frame++) tick(1, .52);
    assert.equal(flight.focus, 1, "A stop partway through a transition settles on the selected film");
    tick(last, .52, true);
    assert.ok(flight.focus > 1 && flight.focus < last);
    for (let i = 2; i < last; i++) {
        assert.ok(Math.abs(projectOffset(flight, i)) >= 1, "Pointer jumps skip intermediate films");
    }
    const before = projectOffset(flight, last);
    advanceProjectFlight(flight, 1, .52, true, false, 0);
    assert.equal(projectOffset(flight, last), before, "A pointer reversal preserves the film's position");
    for (let frame = 0; frame < hz; frame++) tick(0, .52, true);
    assert.equal(flight.focus, 0, "A pointer reversal cancels the previous flight");
    tick(last, 0, true, true);
    assert.equal(flight.focus, last, "Reduced motion switches directly");
    tick(-1, 0);
    tick(2, 2);
    assert.equal(flight.focus, 2, "Re-entry starts on the visible work");
}

for (const dir of [1, -1]) {
    const current = dir === 1 ? 1 : 2;
    const next = current + dir;
    let playing = -1;
    const flight = createProjectFlight();
    for (let i = 0; i <= 101; i++) {
        flight.focus = current + dir * i / 101;
        playing = projectPlayback(playing, i < 50 ? current : next, flight);
        assert.equal(playing, i / 101 < CONFIG.projectFlight.HIDE_AT ? current : next,
            "The live film stays on its surface until that surface leaves view");
    }
    assert.equal(projectPlayback(playing, -1, flight), -1);
}

for (const [viewportWidth, viewportHeight] of detailsLayoutViewports) {
    const view = { viewportWidth, viewportHeight };
    const { projectStage: stage, projectLineHeight, sideOutset } = calculateDetailsLayout(view);
    const margin = stage.compact ? mobileComposition(viewportWidth, viewportHeight).edge :
        calculateHeroSafeZone(view).marginX - sideOutset;
    const lens = viewportHeight / (2 * Math.tan(CONFIG.scene.CAMERA_FOV * Math.PI / 360)) *
        (1 - CONFIG.scene.DETAILS_GROUP_Z / CONFIG.scene.CAMERA_REST_Z);
    const end = Math.floor(CONFIG.projectFlight.HIDE_AT * 100);
    const aims = stage.compact ? [[0, 0]] : [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (const [aimX, aimY] of aims) for (let step = -end; step <= end; step++) {
        const d = step / 100;
        const pose = projectPose(d, aimX, aimY, stage.compact, false);
        const other = projectPose(d + (d < 0 ? 1 : -1), 0, 0, stage.compact, false);
        assert.ok(pose.opacity + other.opacity >= 1, "No blank frame between films");
        assert.ok(pose.z <= 0 && (d === 0 || pose.z < 0), "Only the selected film reaches the front");
        const rotation = new Euler(pose.pitch, pose.yaw, pose.roll, "YXZ");
        for (const x of [-.5, .5]) for (const y of [-.5, .5]) {
            const p = new Vector3(x, y / CONFIG.projectPreview.ASPECT, 0).applyEuler(rotation);
            p.add(new Vector3(pose.x, pose.y, pose.z)).multiplyScalar(stage.previewWidth);
            assert.ok(p.z < lens, "A corner never crosses the near plane");
            p.multiplyScalar(lens / (lens - p.z));
            const pointX = stage.previewX + p.x;
            const pointY = stage.previewTop - p.y;
            const label = `${viewportWidth}×${viewportHeight} at ${d}`;
            assert.ok(pointX > stage.rowWidth || pointY < stage.first - projectLineHeight / 2, `${label}: film clears the index`);
            assert.ok(pointX + margin > 0 && pointX + margin < viewportWidth, `${label}: film clears the sides`);
            assert.ok(pointY + stage.topInset > 0 && pointY + stage.topInset < viewportHeight, `${label}: film remains in frame`);
        }
    }
}

console.log("PASS: responsive project flights settle, reverse and clear the titles at 24, 60 and 120 Hz.");
