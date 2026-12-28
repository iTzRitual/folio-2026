import { projectScroll } from "../src/lib/projectScroll";
import { CONFIG } from "../src/config/constants";
import { achievementsData, bioVariants, projectsData, type BioVariant } from "../src/data/content";
import {
  DETAILS_SECTION_CONTENT,
  DETAILS_SECTION_HEADINGS,
  DETAILS_SECTION_KEYS,
  WIDE_STACKED_SECTION_KEYS,
  type DetailsListSectionKey,
} from "../src/data/detailsContent";
import { calculateDetailsLayout } from "../src/lib/detailsLayout";

export const detailsLayoutViewports = [
  [320, 568], [390, 844], [430, 932], [600, 900], [768, 1024],
  [568, 320], [844, 390], [820, 1180],
  [901, 780], [932, 430], [960, 720], [1024, 420], [1024, 768], [1440, 480],
  [1440, 900], [1920, 1080],
] as const;

export function checkDetailsLayout(fontsReady = false) {
  let scenarios = 0;
  for (const [viewportWidth, viewportHeight] of detailsLayoutViewports) {
    for (const bioVariant of Object.keys(bioVariants) as BioVariant[]) {
      const label = `${viewportWidth}×${viewportHeight}, ${bioVariant}`;
      const assert = (condition: boolean, message: string) => {
        if (!condition) throw new Error(`${label}: ${message}`);
      };
      const layout = calculateDetailsLayout({ viewportWidth, viewportHeight, bioVariant, fontsReady });
      for (const key of DETAILS_SECTION_KEYS) {
        const section = layout.sections[key];
        assert(Object.values(section).every(Number.isFinite), `${key} has finite geometry`);
        assert(section.bodyY >= section.headingY && section.bottomY >= section.bodyY, `${key} preserves vertical order`);
        assert(DETAILS_SECTION_HEADINGS[key].length > 0, `${key} has a heading`);
      }
      for (const key of Object.keys(DETAILS_SECTION_CONTENT) as DetailsListSectionKey[]) {
        if (key === "skills") {
          assert(layout.sectionLines.skills.length === 0, "Hidden skills have no visible copy");
          assert(layout.sections.skills.headingY === layout.sections.skills.bottomY, "Hidden skills take no height");
          continue;
        }
        assert(layout.sectionLines[key].length > 0, `${key} preserves its copy`);
      }
      const order = viewportWidth <= 900 ? DETAILS_SECTION_KEYS.filter(key => key !== "skills") : WIDE_STACKED_SECTION_KEYS;
      for (let index = 1; index < order.length; index++) {
        assert(layout.sections[order[index]].headingY > layout.sections[order[index - 1]].bottomY, `${order[index]} clears the previous section`);
      }
      const detailsBottom = Math.max(...WIDE_STACKED_SECTION_KEYS.map(key => layout.sections[key].bottomY), layout.sections.skills.bottomY);
      assert(layout.sections.bio.headingY > detailsBottom, "Bio reads as a separate screen");
      assert(layout.bioImageWidth > 0 && layout.bioImageHeight > 0 && layout.bioLines.length > 0, "Bio retains its image and copy");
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
        if (stage.compact) {
          assert(layout.sections.skills.headingY === projects.headingY, "A hidden section inserts no mobile gap");
        } else {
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
      for (const achievement of achievementsData) {
        const rows = layout.achievementRows.filter(row => row.href === achievement.link);
        assert(rows.map(row => row.text).join(" ") === achievement.name, "Wrapped achievement links retain the complete copy");
      }
      assert(layout.achievementRows.map(row => row.text).join("\n") === layout.sectionLines.achievements.join("\n"), "Achievement presentation covers every measured line");
      scenarios++;
    }
  }
  return `PASS: ${scenarios} layout scenarios preserve section clearance, Bio separation and complete scroll extents (${fontsReady ? "loaded fonts" : "estimated metrics"}).`;
}
