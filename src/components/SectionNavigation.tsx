import { useContext } from "react";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";
import { DETAILS_SECTION_HEADINGS, DETAILS_SECTION_KEYS } from "@/data/detailsContent";
import "./sectionNavigation.css";

export function SectionNavigation() {
  return (
    <nav className="section-navigation font-karla" aria-label="Portfolio sections" data-lenis-prevent="">
      <details
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
        }}
        onKeyDown={event => {
          if (event.key !== "Escape" || !event.currentTarget.open) return;
          event.preventDefault();
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus({ preventScroll: true });
        }}
      >
        <summary>Jump to section</summary>
        {DETAILS_SECTION_KEYS.map(section => (
          <button type="button" key={section} onClick={() => {
            document.querySelector<HTMLElement>(`h2[data-reading-section="${section}"]`)?.focus({ preventScroll: true });
          }}>
            {DETAILS_SECTION_HEADINGS[section]}
          </button>
        ))}
      </details>
    </nav>
  );
}

export function PortfolioEnd() {
  const journey = useContext(SceneJourneyContext);
  if (!journey?.visit) return null;
  return (
    <button type="button" className="keyboard-passage font-karla" data-reading-section="bio" data-enter-desk=""
      onClick={() => journey.visit?.("desk")}>
      Enter studio
    </button>
  );
}
