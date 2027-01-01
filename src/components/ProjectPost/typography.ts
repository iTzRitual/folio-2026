import { CONFIG } from "@/config/constants";
import type { DetailsLayout } from "@/lib/detailsLayout";

export function applyColumnType(dialog: HTMLDialogElement, layout: DetailsLayout) {
  const { experience, headingFontSize, bodyFontSize, projectStage, bio, sectionGap } = layout;
  const { detailsLayout: details, experience: jobs } = CONFIG;
  const employer = experience.runs.find(run => run.employer);
  const date = experience.runs.find(run => run.right);
  const values = {
    section: headingFontSize + "px",
    heading: (employer?.size ?? bodyFontSize) + "px",
    credit: bodyFontSize + "px",
    body: bio.font + "px",
    meta: (date?.size ?? bodyFontSize) + "px",
    caption: (projectStage.captions?.size ?? date?.size ?? bodyFontSize) + "px",
    measure: details.BIO.MEASURE * bio.font + "px",
    leading: bio.leading,
    "credit-leading": jobs.LINE,
    "caption-leading": details.PROJECT_CAPTION.LEADING,
    tracking: (details.LETTER_SPACING + details.HTML_LETTER_SPACING_OFFSET) + "em",
    "heading-tracking": jobs.NAME_TRACKING + "em",
    "meta-tracking": jobs.DATE_TRACKING + "em",
    "caption-tracking": details.LETTER_SPACING + "em",
    "credit-gap": jobs.ROLE_GAP + "em",
    "block-gap": bio.gap + "px",
    "section-gap": sectionGap + "px",
  };
  for (const [key, value] of Object.entries(values)) dialog.style.setProperty("--column-" + key, String(value));
}
