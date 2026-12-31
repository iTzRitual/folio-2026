"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { gsap } from "gsap";
import * as THREE from "three";
import { projectReel } from "@/lib/mobileComposition";
import { StudyControls } from "../Mobile/StudyControls";
import { CONFIG } from "@/config/constants";
import { projectsData } from "@/data/content";
import {
    useCaseStudyActions,
    useOpenCaseStudy,
} from "@/context/CaseStudyContext";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { caseStudyStage, isCaseStudyActive } from "@/lib/caseStudyStage";
import { applyCaseStudyCamera } from "@/lib/caseStudyCamera";
import { curlUniforms } from "@/lib/detailsCurl";
import { CaseStudyCopy, useCaseStudyLayout } from "./CaseStudyCopy";
import { CaseStudyReturn } from "./CaseStudyReturn";
import {
    acquireRootScrollLock,
    type RootScrollLockLease,
} from "@/lib/rootScrollLock";

const cfg = CONFIG.caseStudy;

/**
 * Opening a case study flies the camera into the hovered preview plate. The
 * plate never moves: the camera translates to it and pushes in until it fills
 * the frame, which is what makes the thumbnail the study's opening image rather
 * than a picture of one. Everything that belongs to the list — the rows, the
 * model, the sheet's fold and its scrim — leaves on the way past.
 */
export function CaseStudyScene() {
    const openIndex = useOpenCaseStudy();
    const { close, restoreFocus } = useCaseStudyActions();
    const { camera, viewport, size, events } = useThree();
    const prefersReducedMotion = usePrefersReducedMotion();
    const tuning = useDebugSettings().projectPreview;

    // Kept past the close, so the copy fading out is still the copy that was
    // opened and its measured height stops moving under the exit.
    const [shown, setShown] = useState<number | null>(null);
    if (openIndex !== null && openIndex !== shown) setShown(openIndex);
    const study = shown !== null ? projectsData[shown] : null;

    const anchor = useRef(new THREE.Vector3());
    const scroll = useRef(0);
    const scrollTarget = useRef(0);
    const reveal = useRef(0);
    const engaged = useRef(false);
    const contentRef = useRef<THREE.Group>(null);
    // The frame the camera lands in, which every measurement below is authored
    // against: the plate stays the same size in world units the whole way, so
    // the frame is only ever a matter of how close the camera gets to it.
    const reel = projectReel(size.width, size.height);
    const mobile = reel.compact;
    const plateWidth = mobile
        ? viewport.width * reel.previewWidth / size.width
        : viewport.width * CONFIG.projectPreview.WIDTH_FRACTION * tuning.sizeMult;
    const plateHeight = plateWidth / CONFIG.projectPreview.ASPECT;
    const fill = mobile ? Math.min(CONFIG.mobile.CASE_FILL, size.height * .81 / size.width) : cfg.FILL;
    const distance =
        (CONFIG.scene.CAMERA_REST_Z * plateWidth) / (fill * viewport.width);
    const frameWidth = plateWidth / fill;
    const frameHeight = frameWidth / (viewport.width / viewport.height);
    const em = frameWidth * (mobile ? Math.min(22, Math.max(17, size.width * .046)) / size.width : cfg.EM_MULT);
    const textWidth = frameWidth * (mobile ? Math.min(.89, 590 / size.width) : cfg.TEXT_WIDTH_MULT);
    const pxPerUnit = frameWidth > 0 ? size.width / frameWidth : 0;

    const top = mobile ? 88 / pxPerUnit : 0;
    const plateOffset = mobile ? frameHeight * .5 - top - plateHeight * .5 : cfg.PLATE_OFFSET * frameHeight;
    const gap = mobile ? em * 1.65 : frameHeight * cfg.COPY_GAP_MULT;
    const layout = useCaseStudyLayout(study, em, textWidth, pxPerUnit, mobile);
    const limit = Math.max(
        mobile ? top + plateHeight + gap + layout.height + em * 4 - frameHeight : layout.height + frameHeight * cfg.SCROLL_OVERSHOOT_MULT,
        0,
    );
    const transitionSettingsRef = useRef({ prefersReducedMotion });
    transitionSettingsRef.current = { prefersReducedMotion };

    useEffect(() => {
        const transition = transitionSettingsRef.current;
        if (openIndex === null) {
            gsap.to(caseStudyStage, {
                progress: 0,
                duration: transition.prefersReducedMotion
                    ? 0
                    : cfg.CLOSE_DURATION,
                ease: "power3.inOut",
                overwrite: true,
            });
            return;
        }

        const instant = caseStudyStage.instant;
        caseStudyStage.instant = false;

        anchor.current.copy(caseStudyStage.pose);
        scroll.current = 0;
        scrollTarget.current = 0;
        gsap.fromTo(
            caseStudyStage,
            { progress: 0 },
            {
                progress: 1,
                duration:
                    transition.prefersReducedMotion || instant
                        ? 0
                        : cfg.FLIGHT_DURATION,
                ease: "power3.inOut",
                overwrite: true,
            },
        );
    }, [openIndex]);

    useEffect(() => {
        if (!prefersReducedMotion) return;
        gsap.to(caseStudyStage, {
            progress: openIndex === null ? 0 : 1,
            duration: 0,
            overwrite: true,
        });
    }, [openIndex, prefersReducedMotion]);

    useEffect(() => {
        if (openIndex === null) return;
        scroll.current = THREE.MathUtils.clamp(scroll.current, 0, limit);
        scrollTarget.current = THREE.MathUtils.clamp(
            scrollTarget.current,
            0,
            limit,
        );
    }, [openIndex, limit, pxPerUnit]);

    useEffect(() => {
        if (openIndex === null) return;

        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                close();
                return;
            }
            if (event.altKey || event.ctrlKey || event.metaKey) return;
            if (
                event.target instanceof Element &&
                event.target.closest(
                    "input, textarea, select, [contenteditable], [role=slider]",
                )
            ) return;
            const step = cfg.KEY_SCROLL_STEP_PX / Math.max(pxPerUnit, 1);
            const page = frameHeight * cfg.KEY_SCROLL_PAGE_FRACTION;
            const positions: Record<string, number> = {
                ArrowDown: scrollTarget.current + step,
                ArrowUp: scrollTarget.current - step,
                PageDown: scrollTarget.current + page,
                PageUp: scrollTarget.current - page,
                Home: 0,
                End: limit,
            };
            if (!Object.hasOwn(positions, event.key)) return;
            const next = positions[event.key];
            event.preventDefault();
            scrollTarget.current = THREE.MathUtils.clamp(next, 0, limit);
            if (mobile) document.querySelector("[data-study-scroll]")?.scrollTo(0, scrollTarget.current * pxPerUnit);
        };

        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [openIndex, close, frameHeight, limit, pxPerUnit, mobile]);

    // The page scroll drives the details sheet, so leaving it live would slide
    // the sheet out from under a camera that is no longer looking at it. Handed
    // back from the frame loop rather than from this effect's cleanup: the
    // cleanup runs when the close *starts*, and the sheet has to hold still all
    // the way through the return flight.
    const scrollLock = useRef<RootScrollLockLease | null>(null);
    const studyRoot = useRef<HTMLElement | null>(null);

    const releaseScroll = useCallback(() => {
        studyRoot.current?.classList.remove("case-study-open");
        studyRoot.current = null;
        if (!scrollLock.current) return;
        scrollLock.current.release();
        scrollLock.current = null;
    }, []);

    useEffect(() => {
        if (openIndex === null) return;
        if (events.connected instanceof HTMLElement && studyRoot.current !== events.connected) {
            studyRoot.current?.classList.remove("case-study-open");
            studyRoot.current = events.connected;
            studyRoot.current.classList.add("case-study-open");
        }
        scrollLock.current ??= acquireRootScrollLock(window.scrollY, {
            preventNativeScroll: true,
        });
    }, [openIndex, events.connected]);

    // Nothing else owns the camera, the bend or the lock, so going away
    // mid-flight would leave the scene wherever the flight had got to.
    useEffect(
        () => () => {
            gsap.killTweensOf(caseStudyStage);
            caseStudyStage.progress = 0;
            caseStudyStage.dim = 0;
            caseStudyStage.plate.mode = "cursor";
            caseStudyStage.plate.follow = 1;
            curlUniforms.uCurlDim.value = 0;
            releaseScroll();
        },
        [releaseScroll],
    );

    useEffect(() => {
        if (openIndex === null) return;
        // Capture phase, and stopped for good: the page's smooth-scroll runner
        // listens on window and scrolls the document itself, which `overflow:
        // hidden` does nothing about. Taking the event before it reaches anyone
        // is the only way to keep the wheel without tearing that runner down.
        const onWheel = (event: WheelEvent) => {
            if (mobile) return;
            // Only the vertical half. A sideways two-finger flick is the
            // browser's own back gesture, and a better way out of a case study
            // than anything worth reimplementing here. It is still taken off
            // the smooth-scroll runner, which cancels anything carrying a
            // vertical component and would swallow the gesture with it, but
            // deliberately not cancelled here: the browser is the one that
            // should act on it.
            if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
                event.stopPropagation();
                event.stopImmediatePropagation();
                return;
            }

            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            scrollTarget.current = THREE.MathUtils.clamp(
                scrollTarget.current + (event.deltaY / size.height) * frameHeight,
                0,
                limit,
            );
        };

        window.addEventListener("wheel", onWheel, {
            capture: true,
            passive: false,
        });
        return () =>
            window.removeEventListener("wheel", onWheel, { capture: true });
    }, [openIndex, size.height, frameHeight, layout.height, limit, mobile]);

    // Ahead of everything that reads what it writes, so the plate, the curl and
    // the sheet all act on this frame's flight rather than the last one's.
    useFrame((_, delta) => {
        const p = caseStudyStage.progress;
        const flying = isCaseStudyActive();
        // One last pass at rest hands the camera, the plate and the curl back
        // in their resting state; after that the scene is none of our business.
        if (!flying && !engaged.current) return;
        engaged.current = flying;

        const dt = Math.min(delta, 1 / 30);
        scroll.current = prefersReducedMotion || mobile
            ? scrollTarget.current
            : THREE.MathUtils.damp(
                scroll.current,
                scrollTarget.current,
                cfg.SCROLL_DAMPING,
                dt,
            );

        const target = anchor.current;
        const plateY =
            target.y + plateOffset * (mobile ? p : 1) + scroll.current * p;

        applyCaseStudyCamera(camera, target, distance, p);

        const control = caseStudyStage.plate;
        if (!flying) {
            control.mode = "cursor";
            control.follow = 1;
            control.width = 0;
            releaseScroll();
            restoreFocus();
        } else {
            control.mode = "placed";
            // Ramped rather than cut, so the plate's hover grade and resting
            // glitch leave over the flight instead of on the click.
            control.follow = 1 - p;
            control.width = 0;
            control.x = target.x;
            control.y = plateY;
            control.z = target.z;
        }

        caseStudyStage.dim = THREE.MathUtils.clamp(
            (p - cfg.LIST_DIM_START) / cfg.LIST_DIM_SPAN,
            0,
            1,
        );
        curlUniforms.uCurlDim.value = caseStudyStage.dim;
        // A plate about to fill the frame cannot stay rolled around the sheet's
        // fold. Written every frame, which takes the bend off the layout effect
        // that owns it at rest — the value at p = 0 is the same one.
        curlUniforms.uCurlBend.value = prefersReducedMotion ? 0 : 1 - p;

        reveal.current = THREE.MathUtils.clamp(
            (p - cfg.COPY_START) / cfg.COPY_RAMP,
            0,
            1,
        );

        const content = contentRef.current;
        if (content) {
            content.position.set(
                target.x - textWidth / 2,
                plateY - plateHeight / 2 - gap,
                target.z,
            );
            content.visible = p > 1e-3;
        }

    }, -1);

    return (
        <group ref={contentRef} visible={false}>
            {study && (
                <>
                    <CaseStudyCopy
                        title={study.title}
                        layout={layout}
                        progressRef={reveal}
                        pxPerUnit={pxPerUnit}
                    />
                    {/*
                      Above the image rather than pinned to the frame: it is
                      the study's own masthead, and it leaves with the image
                      the copy scrolls up past.
                    */}
                    {mobile ? (openIndex !== null && <StudyControls
                        project={study} height={(limit + frameHeight) * pxPerUnit}
                        scale={pxPerUnit} scrollTargetRef={scrollTarget} />) : <CaseStudyReturn
                        onFocus={() => { scrollTarget.current = 0; }}
                        position={[
                            (textWidth - plateWidth) / 2,
                            plateHeight + frameHeight * (
                                    cfg.COPY_GAP_MULT + cfg.MARK_GAP_MULT
                                ),
                            0,
                        ]}
                        progressRef={reveal}
                        blocks={layout.blocks}
                        em={em}
                        width={plateWidth}
                        pxPerUnit={pxPerUnit}
                    />}
                </>
            )}
        </group>
    );
}
