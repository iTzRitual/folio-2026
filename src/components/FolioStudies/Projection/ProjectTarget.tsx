import { useFrame } from "@react-three/fiber";
import { useRef, type ComponentProps, type RefObject } from "react";
import { Vector3, type Group } from "three";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { projectsData } from "@/data/content";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { pointAtProject, releaseProjectFocus } from "@/lib/cvPreview";
import { curlAngle, curlDropOpacity } from "@/lib/detailsCurl";
import type { ProjectionState } from "./types";

type Props = Pick<ProjectionState, "gate" | "selection"> & Pick<ComponentProps<"div">, "className" | "style" | "children"> & {
  index: number;
  design?: string;
  group: RefObject<Group | null>;
  hit: RefObject<HTMLDivElement | null>;
  span: number;
  horizontal?: boolean;
};

export function ProjectTarget({ index, gate, selection, group, hit, span, design = "plain", horizontal, ...props }: Props) {
  const { pxTo3DWidth: unit } = useHeroLayout();
  const point = useRef(new Vector3());

  useFrame(() => {
    const row = group.current;
    const link = hit.current;
    if (!row || !link) return;
    const y = row.getWorldPosition(point.current).y;
    const enabled = gate.current.visible && caseStudyStage.progress < .001 && curlAngle(y) === 0 && curlDropOpacity(y) > .6;
    if (link.hidden === enabled) link.toggleAttribute("hidden", !enabled);
    if (link.inert === enabled) link.toggleAttribute("inert", !enabled);
    const active = selection.current.active === index;
    const anchor = link.firstElementChild as HTMLAnchorElement;
    if (anchor.dataset.active !== String(active)) anchor.setAttribute("data-active", String(active));
  }, -.1);

  const choose = (keyboard: boolean) => {
    if (gate.current.visible) pointAtProject(selection.current, index, keyboard);
  };

  return (
    <PortfolioHtml center position={[span * unit / 2, 0, 0]}>
      <div ref={hit} data-list-layout={design} hidden {...props}
        onPointerMove={event => {
          if (event.pointerType === "mouse" && !selection.current.focused) choose(false);
        }}
        onFocus={event => { if (event.target.matches(":focus-visible")) choose(true); }}
        onBlur={() => releaseProjectFocus(selection.current)}
        onKeyDown={event => {
          const previous = event.key === "ArrowUp" || (horizontal && event.key === "ArrowLeft");
          const next = event.key === "ArrowDown" || (horizontal && event.key === "ArrowRight");
          if (!previous && !next) return;
          const target = projectsData[index + (previous ? -1 : 1)];
          if (!target) return;
          const anchor = document.querySelector<HTMLAnchorElement>(`[data-featured-project="${target.slug}"]`);
          if (!anchor?.getClientRects().length) return;
          event.preventDefault();
          anchor.focus({ preventScroll: true });
        }} />
    </PortfolioHtml>
  );
}
