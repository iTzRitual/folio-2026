import { projectScroll } from "../src/lib/projectScroll";
import { CONFIG } from "../src/config/constants";
import { achievementsData, educationData, bioVariants, experienceData, projectsData, skillsData, type BioVariant } from "../src/data/content";
import {
  DETAILS_SECTION_CONTENT,
  DETAILS_SECTION_HEADINGS,
  DETAILS_SECTION_KEYS,
  WIDE_STACKED_SECTION_KEYS,
  type DetailsListSectionKey,
} from "../src/data/detailsContent";
import { calculateDetailsLayout, type DetailsLayout } from "../src/lib/detailsLayout";
import { keyboard } from "../src/lib/toolkitLayout";
import { measureTextWidth } from "../src/lib/textMetrics";

export const detailsLayoutViewports = [
  [320, 568], [390, 844], [430, 932], [600, 900], [768, 1024],
  [568, 320], [844, 390], [820, 1180],
  [901, 780], [932, 430], [960, 720], [1024, 420], [1024, 768], [1440, 480],
  [1440, 900], [1920, 1080],
] as const;

function checkExperience(layout: DetailsLayout, ready: boolean, assert: (condition: boolean, message: string) => void) {
  const { experience: { marks, runs, height }, sections: { experience }, bodyMaxWidth } = layout;
  assert(Math.abs(experience.bottomY - experience.bodyY - height) < .001, "Experience reserves its entire height");
  assert(marks.length === experienceData.length, "Each employer has one mark");
  const boxes = marks.map(mark => ({ left: mark.x, right: mark.x + mark.size, top: mark.y, bottom: mark.y + mark.size }));
  for (const [i, run] of runs.entries()) {
    const width = measureTextWidth(run.text, run.size, run.tracking, ready);
    const left = run.right ? run.x - width : run.x;
    const right = left + width;
    const top = run.y;
    const bottom = top + run.size;
    assert(width > 0 && left >= -.01 && right <= bodyMaxWidth + .01, `${run.text} fits the column`);
    assert(top >= 0 && bottom <= height + .01, `${run.text} fits the section`);
    assert(boxes.every(b => b.right <= left + .01 || b.left >= right - .01 || b.bottom <= top || b.top >= bottom),
      `${run.text} clears the marks and adjacent words`);
    if (run.year === run.text) {
      const phrase = runs[i - 1];
      assert(phrase.year === run.year && phrase.order === run.order && phrase.y > top, "Years stay raised on their phrase's line");
    }
    boxes.push({ left, right, top, bottom });
  }
  const [, micro, school, galactic] = marks;
  assert(school.y === micro.y ? school.x > micro.x : school.y > micro.y, "Medical follows micro1");
  assert(galactic.x === 0 && galactic.y > school.y + school.size, "Galactic Reborn has its own row");
  const description = runs.filter(run => run.order > galactic.order).map(run => run.text).join(" ");
  assert(description === experienceData[3].story.map(part => `${part.lead} ${part.focus}`).join(" "), "Galactic Reborn preserves the full sentence");
  for (const item of experienceData) {
    const mark = marks.find(mark => mark.logo === item.logo);
    assert(runs.filter(run => run.order === mark?.order && run.text === item.company && run.employer === item).length === 1, `${item.company} has one heading`);
    if ("story" in item) for (const part of item.story) {
      if (!("year" in part)) {
        assert(runs.some(run => run.text === part.focus && !run.year), "Galactic Reborn keeps its highlighted work");
        continue;
      }
      assert(runs.filter(run => run.text === part.year).length === 1, `${part.year} stays in the work history`);
    }
  }
}

export function checkDetailsLayout(fontsReady = false) {
  let scenarios = 0;
  for (const [viewportWidth, viewportHeight] of detailsLayoutViewports) {
    for (const bioVariant of Object.keys(bioVariants) as BioVariant[]) {
      const label = `${viewportWidth}×${viewportHeight}, ${bioVariant}`;
      const assert = (condition: boolean, message: string) => {
        if (!condition) throw new Error(`${label}: ${message}`);
      };
      const layout = calculateDetailsLayout({ viewportWidth, viewportHeight, bioVariant, fontsReady });
      checkExperience(layout, fontsReady, assert);
      checkExperience(calculateDetailsLayout({
        viewportWidth, viewportHeight, bioVariant, fontsReady,
        device: { variant: "pick", safe: { top: 0, bottom: 0, side: 0 }, touch: true },
      }), fontsReady, assert);
      for (const key of DETAILS_SECTION_KEYS) {
        const section = layout.sections[key];
        assert(Object.values(section).every(Number.isFinite), `${key} has finite geometry`);
        assert(section.bodyY >= section.headingY && section.bottomY >= section.bodyY, `${key} preserves vertical order`);
        assert(DETAILS_SECTION_HEADINGS[key].length > 0, `${key} has a heading`);
      }
      for (const key of Object.keys(DETAILS_SECTION_CONTENT) as DetailsListSectionKey[]) {
        assert(layout.sectionLines[key].length > 0, `${key} preserves its copy`);
      }
      const { tools, sections: { skills } } = layout;
      assert(Math.abs(skills.bottomY - skills.bodyY - tools.height) < .001, "Skills reserve one stable block");
      assert(tools.pad.width > 0 && tools.pad.width <= layout.bodyMaxWidth, "Keys fit the column");
      assert(tools.content.length === skillsData.length && tools.content.length === keyboard.keys.length, "Every key has copy");
      for (const [i, runs] of tools.content.entries()) {
        const { focus, line } = skillsData[i];
        assert(runs[0].text === focus && runs.slice(1).map(run => run.text).join(" ") === line, focus + " keeps its copy");
        for (const run of runs) {
          const width = measureTextWidth(run.text, run.size, CONFIG.toolkit.TRACK, fontsReady);
          assert(run.x >= tools.pad.width || run.y >= tools.pad.height, focus + " clears the keyboard");
          assert(run.x + width <= layout.bodyMaxWidth + .01, focus + " fits the column");
          assert(run.y + run.size <= tools.height + .01, focus + " clears Education");
        }
      }
      const order = DETAILS_SECTION_KEYS;
      for (let index = 1; index < order.length; index++) {
        assert(layout.sections[order[index]].headingY > layout.sections[order[index - 1]].bottomY, `${order[index]} clears the previous section`);
      }
      const detailsBottom = Math.max(...WIDE_STACKED_SECTION_KEYS.map(key => layout.sections[key].bottomY));
      assert(layout.sections.bio.headingY > detailsBottom, "Bio reads as a separate screen");
      assert(layout.bioImageWidth > 0 && layout.bioImageHeight > 0 && layout.bio.lines.length > 0, "Bio retains its image and copy");
      assert(layout.bio.lines.map(line => line.text).join(" ") === bioVariants[bioVariant].join(" ").replaceAll("\n", " "), "All biography words survive wrapping");
      const bioTop = layout.sections.bio.headingY + layout.bio.headingInset;
      assert(layout.sections.bio.headingY <= layout.overflow, "Bio can be reached without moving the workstation camera");
      for (const [i, line] of layout.bio.lines.entries()) {
        const baseline = bioTop + line.y;
        assert(baseline + layout.bio.font <= layout.contentHeight + .01, "Each bio row fits the scroll extent");
        assert(!i || line.y >= layout.bio.lines[i - 1].y + layout.bio.font, "Bio rows never overlap");
        assert(baseline >= layout.bioImageY + layout.bioImageHeight - .01 || line.x >= layout.bioImageWidth, "Bio copy clears the portrait");
      }
      assert(layout.bioImageY + layout.bioImageHeight <= layout.contentHeight, "Bio image stays within the scroll extent");
      assert(layout.contentHeight <= layout.overflow + layout.usableHeight + 1e-6, "The scroll extent includes all content");
      assert(layout.overflow >= 0 && Number.isFinite(layout.overflow), "Overflow is finite and nonnegative");
      assert(layout.sectionLines.projects.length === projectsData.length, "All project rows are present");
      const stage = layout.projectStage;
      {
        const last = projectsData.length - 1;
        const { projects, experience, achievements } = layout.sections;
        const pitch = layout.projectLineHeight;
        assert(projects.headingY > experience.bottomY, "Experience clears the project preview");
        if (!stage.compact) {
          const spacing = layout.headingFontSize * CONFIG.detailsLayout.SECTION_GAP_MULT;
          assert(Math.abs(projects.headingY - experience.bottomY - spacing) < .001, "Projects follow Experience by one section gap");
        }
        assert(Math.abs(projects.bottomY - projects.headingY - stage.travel - stage.block) < .001,
          "The project stage owns its full scroll distance");
        assert(projects.bottomY < achievements.headingY, "The last preview clears achievements");
        assert(pitch >= 44 && stage.fontSize >= 15 && layout.bodyFontSize >= 15, "Body and project type stay readable");
        assert(stage.first + (stage.rows - .5) * pitch <= stage.block + .001, "All visible titles fit the stage");
        const filmLeft = stage.previewX - stage.previewWidth / 2;
        const filmBottom = stage.previewTop + stage.previewWidth / (2 * CONFIG.projectPreview.ASPECT);
        const rowTop = stage.first - pitch / 2;
        assert(filmLeft >= 0 && filmBottom <= stage.block + .001, "The film fits inside the project stage");
        assert(filmLeft > stage.rowWidth || filmBottom < rowTop, "Titles and film never overlap");
        assert(stage.previewWidth >= (stage.compact ? 200 : 240), "The preview stays legible");
        for (const metrics of stage.type) {
          const { focusSize, titleSpan, prefix, extraWidth } = metrics;
          assert(focusSize > stage.fontSize, "The active title grows, even beside a caption");
          assert(prefix + (titleSpan + 1) * focusSize + extraWidth <= stage.rowWidth + .01, "Full title clears the annotation");
        }
        if (stage.travel) {
          for (let index = 0; index <= last; index++) {
            const distance = stage.step * index;
            for (const previous of [index - 1, index + 1]) {
              const frame = projectScroll(distance, stage, pitch, last, previous);
              assert(frame.index === index && frame.offset === distance, "Every project activates in both directions");
            }
          }
          assert(projectScroll(stage.step * .51, stage, pitch, last, 0).index === 0, "Threshold jitter keeps the current project");
          assert(projectScroll(stage.travel * 4, stage, pitch, last, 0).index === last, "A jump reaches the last preview");
        }
      }
      for (const key of ["achievements", "education", "courses"] as const) {
        const block = layout.qualifications[key];
        const section = layout.sections[key];
        assert(Math.abs(section.bottomY - section.bodyY - block.height) < .001, key + " reserves its measured height");
        for (const run of block.runs) {
          assert(run.x >= 0 && run.x + run.width <= layout.bodyMaxWidth + .01, key + " fits " + run.text);
          assert(run.y >= 0 && run.y + run.size <= block.height + .01, key + " contains " + run.text);
        }
      }
      const { education, achievements, courses } = layout.qualifications;
      assert(courses.sculptures.length === 3 && courses.links.length === 5, "Course topics and official sites are present");
      const pending = courses.runs.filter(run => run.text === "In progress");
      assert(pending.length === 3, "Each active course has its own status");
      for (const name of ["WebGPU & TSL", "Three.js Journey", "AI for UI"]) {
        const label = courses.runs.find(run => run.text === name);
        assert(!!label && pending.some(run => Math.abs(run.y - label.y) < label.size / 2 && run.x > label.x + label.width),
          name + " has an aligned status");
      }
      assert(achievements.links[0].href === achievementsData[0].link, "Blackhole links to the challenge submission");
      assert(education.links.length === educationData.length, "Each degree has a reader");
      for (const [i, thesis] of educationData.entries()) {
        const { heading, action, cover, href } = education.links[i];
        assert(!!cover && href.endsWith(thesis.file + ".pdf"), "Every cover opens its thesis");
        assert(action.y >= heading.y + heading.height, "The reader link clears the degree");
        assert(thesis.chapters.some(([page]) => page === thesis.entry), "The entry is a chapter");
        assert(education.runs.map(run => run.text).join(" ").includes(thesis.title), "Full thesis title remains visible");
      }
      scenarios++;
    }
  }
  return `PASS: ${scenarios} layout scenarios preserve section clearance, Bio separation and complete scroll extents (${fontsReady ? "loaded fonts" : "estimated metrics"}).`;
}
