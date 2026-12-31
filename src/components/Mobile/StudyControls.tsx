import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, type RefObject } from "react";
import { useCaseStudyActions } from "@/context/CaseStudyContext";
import { type CaseStudy } from "@/data/content";
import { caseStudyStage } from "@/lib/caseStudyStage";

const origin = (): [number, number] => [0, 0];

export function StudyControls({ project, height, scale, scrollTargetRef }: {
  project: CaseStudy; height: number; scale: number; scrollTargetRef: RefObject<number>;
}) {
  const { close, focusStudy } = useCaseStudyActions();
  const surface = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const landed = useRef(false);
  useEffect(() => {
    landed.current = false;
    surface.current?.scrollTo(0, 0);
  }, [project]);
  useFrame(() => {
    const node = surface.current;
    if (!node) return;
    const p = caseStudyStage.progress;
    node.style.opacity = String(Math.max(0, (p - .72) / .28));
    if (p === 1 && !landed.current && back.current) {
      landed.current = true;
      focusStudy(back.current);
    }
  });
  return (
    <Html wrapperClass="case-study-overlay" calculatePosition={origin} zIndexRange={[16777300, 16777300]}>
      <div key={project.slug} ref={surface} data-study-scroll="" data-lenis-prevent-touch role="region" aria-label={project.title}
        className="mobile-study font-karla" onScroll={event => {
          scrollTargetRef.current = event.currentTarget.scrollTop / scale;
        }}>
        <nav>
          <button type="button" ref={back} onClick={close}>‹ Projects</button>
          <a href={project.link} target="_blank" rel="noopener noreferrer">
            {"linkLabel" in project ? project.linkLabel : "Open project"} ↗
          </a>
        </nav>
        <div style={{ height }} />
      </div>
    </Html>
  );
}
