"use client";

import { useEffect, useMemo, useRef, type MouseEvent } from "react";
import { CanvasTexture, MathUtils, SRGBColorSpace, type Mesh, type MeshBasicMaterial } from "three";
import { CONFIG, FONTS } from "@/config/constants";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSweptColor } from "@/context/ThemeContext";
import { LINK_ARROW_URL, useColorTexture } from "@/hooks/useColorTexture";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { applyCurlShader } from "@/lib/detailsCurl";
import type { DetailsLayout } from "@/lib/detailsLayout";
import type { Publication } from "@/lib/qualificationsLayout";
import { PortfolioHtml } from "../PortfolioHtml";
import { ThesisAppendix } from "./ThesisAppendix";
import { CourseSculpture } from "./CourseSculpture";
import { CompanyMark } from "./Experience";
import { DetailsText } from "./DetailsText";
import { useCurlFade } from "./useCurlFade";

type Layout = DetailsLayout["qualifications"]["education" | "courses"];
const Q = CONFIG.qualifications;
const timing = CONFIG.detailsTimings;
const delay = (order: number) => timing.BODY_DELAY + order * timing.BODY_STAGGER_STEP;

function pageMap(image: HTMLImageElement, tint: string) {
    const canvas = document.createElement("canvas");
    canvas.width = 384;
    canvas.height = 512;
    const ctx = canvas.getContext("2d")!;
    ctx.beginPath();
    ctx.roundRect(32, 30, 320, 452, [9, 18, 18, 12]);
    ctx.fillStyle = tint;
    ctx.shadowColor = "#0006";
    ctx.shadowBlur = 15;
    ctx.shadowOffsetY = 8;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.clip();
    ctx.globalCompositeOperation = "multiply";
    ctx.drawImage(image, 32, 30, 320, 452);
    const spine = ctx.createLinearGradient(32, 0, 62, 0);
    spine.addColorStop(0, "#0003");
    spine.addColorStop(.42, "#0000");
    spine.addColorStop(.68, "#0002");
    spine.addColorStop(1, "#0000");
    ctx.fillStyle = spine;
    ctx.fillRect(32, 30, 320, 452);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return texture;
}

function Leaf({ src, tilt, rect, tint, ready, order, active }: {
    src: string; tilt: number; rect: Publication["heading"]; tint: string;
    ready: boolean; order: number; active: { current: boolean };
}) {
    const { pxTo3DWidth: unit, pxTo3DHeight: vertical } = useHeroLayout();
    const image = useColorTexture(src);
    const map = useMemo(() => pageMap(image.image as HTMLImageElement, tint), [image, tint]);
    useEffect(() => () => map.dispose(), [map]);
    const mesh = useRef<Mesh>(null);
    const elapsed = useRef(0);
    const reduced = usePrefersReducedMotion();
    const { groupRef } = useCurlFade((visible, delta) => {
        if (!mesh.current || !ready || (!elapsed.current && visible < CONFIG.detailsReveal.MIN_VISIBLE_OPACITY)) return;
        elapsed.current += Math.min(delta, CONFIG.detailsReveal.MAX_FRAME_DELTA);
        const t = MathUtils.clamp((elapsed.current - delay(order)) / CONFIG.copy.DURATION, 0, 1);
        (mesh.current.material as MeshBasicMaterial).opacity = reduced ? 1 : t;
        const target = tilt + (active.current && !reduced ? Math.sign(tilt) * Q.FAN : 0);
        mesh.current.rotation.z = MathUtils.damp(mesh.current.rotation.z, MathUtils.degToRad(target), Q.FAN_SPEED, delta);
    });
    return (
        <group ref={groupRef} position={[(rect.x + rect.width * .5) * unit, -(rect.y + rect.height * .5) * vertical, 0]}>
            <mesh ref={mesh} renderOrder={tilt + 15} rotation-z={MathUtils.degToRad(tilt)}>
                <planeGeometry args={[rect.width * unit * 384 / 320, rect.height * vertical * 512 / 452, 1, CONFIG.detailsCurl.GLYPH_DETAIL]} />
                <meshBasicMaterial map={map} transparent opacity={0} depthWrite={false} toneMapped={false} onBeforeCompile={applyCurlShader} />
            </mesh>
        </group>
    );
}

type Section = "achievements" | "education" | "courses";

function PublicationLink({ link, ready, section }: { link: Publication; ready: boolean; section: Section }) {
    const { pxTo3DWidth: unit, pxTo3DHeight: vertical } = useHeroLayout();
    const { label, thesis, cover, href } = link;
    const arrow = useColorTexture(LINK_ARROW_URL);
    const icon = useRef<MeshBasicMaterial>(null);
    const underline = useRef<MeshBasicMaterial>(null);
    const source = useRef<HTMLSpanElement>(null);
    const active = useRef(false);
    const elapsed = useRef(0);
    const reduced = usePrefersReducedMotion();
    const dismiss = useRef<(() => void) | undefined>(undefined);
    useEffect(() => () => dismiss.current?.(), []);
    const { groupRef, twinRef } = useCurlFade((visible, delta) => {
        if (!ready || !icon.current || !underline.current) return;
        if (elapsed.current || visible >= CONFIG.detailsReveal.MIN_VISIBLE_OPACITY) {
            elapsed.current += Math.min(delta, CONFIG.detailsReveal.MAX_FRAME_DELTA);
            icon.current.opacity = reduced ? 1 : MathUtils.clamp((elapsed.current - delay(label.order)) / CONFIG.copy.DURATION, 0, 1);
        }
        const target = icon.current.opacity * (active.current ? 1 : thesis ? .36 : 0);
        underline.current.opacity = reduced ? target : MathUtils.damp(underline.current.opacity, target, Q.FAN_SPEED, delta);
    });
    const color = useSweptColor("textPrimary", groupRef, hex => {
        icon.current?.color.set(hex);
        underline.current?.color.set(hex);
    });
    const open = async (event: MouseEvent<HTMLAnchorElement>) => {
        if (!thesis || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const caller = event.currentTarget;
        try {
            const { openThesis } = await import("../ThesisReader/reader");
            if (source.current && caller.isConnected) dismiss.current = openThesis(thesis, caller, source.current);
        } catch {
            window.location.assign(href + "#page=" + thesis.entry);
        }
    };
    const hit = (area: Publication["action"], header = false) => (
        <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="scene-focus absolute block pointer-events-auto cursor-pointer"
            aria-label={thesis ? "View thesis · " + thesis.field + ", PDF in Polish" : label.text}
            aria-haspopup={thesis ? "dialog" : undefined}
            data-reading-section={header ? undefined : section}
            data-reading-offset={area.y + area.height}
            tabIndex={header ? -1 : 0}
            aria-hidden={header || undefined}
            onClick={open}
            onMouseEnter={() => { active.current = true; }}
            onMouseLeave={() => { active.current = false; }}
            onFocus={() => { active.current = true; }}
            onBlur={() => { active.current = false; }}
            style={{ left: area.x - label.x, top: area.y - label.y, width: area.width, height: area.height }}
        >
            {header && cover && <span ref={source} className="block" style={{ width: cover.width, height: cover.height }} />}
        </a>
    );
    const size = label.size * unit;
    return (
        <>
            {cover && thesis && [
                [Q.BACK_TILT, "-next", "#bcbab7"],
                [Q.INNER_TILT, "-next", "#deddd9"],
                [Q.COVER_TILT, "", "#ffffff"],
            ].map(([tilt, suffix, tint]) => (
                <Leaf key={tilt} rect={cover} src={"/theses/" + thesis.id + suffix + ".webp"} tilt={Number(tilt)}
                    tint={String(tint)} order={label.order - 3} ready={ready} active={active} />
            ))}
            <group ref={groupRef} position={[label.x * unit, -label.y * vertical, 0]}>
                <mesh position={[label.width * unit + size * .58, -size * .5, 0]}>
                    <planeGeometry args={[size * .56, size * .56]} />
                    <meshBasicMaterial ref={icon} map={arrow} color={color} opacity={0} transparent depthWrite={false} toneMapped={false} onBeforeCompile={applyCurlShader} />
                </mesh>
                <mesh position={[label.width * unit / 2, -size * 1.06, 0]}>
                    <planeGeometry args={[label.width * unit, vertical * 1.2]} />
                    <meshBasicMaterial ref={underline} color={color} opacity={0} transparent depthWrite={false} toneMapped={false} onBeforeCompile={applyCurlShader} />
                </mesh>
                <PortfolioHtml zIndexRange={[16777280, 16777275]}>
                    <div className="relative" ref={twinRef}>
                        {cover && hit(link.heading, true)}
                        {hit(link.action)}
                    </div>
                </PortfolioHtml>
            </group>
            {link.appendix && <ThesisAppendix layout={link.appendix} ready={ready} delay={delay(label.order - 3)} />}
        </>
    );
}

export function Qualifications({ layout, ready, section }: { layout: Layout; ready: boolean; section: Section }) {
    const { pxTo3DWidth: unit, pxTo3DHeight: vertical } = useHeroLayout();
    return (
        <>
            {"sculptures" in layout && layout.sculptures.map(item => (
                <CourseSculpture key={item.image} item={item} ready={ready} />
            ))}
            {layout.marks.map(mark => <CompanyMark key={mark.logo} mark={mark} ready={ready} />)}
            {layout.runs.map((run, i) => (
                <DetailsText
                    key={i} text={run.text}
                    position={[run.x * unit, -run.y * vertical, 0]}
                    anchorX="left" anchorY="top"
                    calculatedFontSize={run.size * unit} pixelFontSize={run.size}
                    font={run.bold ? FONTS.karlaExtraBold : FONTS.karlaLight}
                    fontWeightClass={run.bold ? "font-black" : "font-light"}
                    role={run.role} startTrigger={ready} delay={delay(run.order)}
                    letterSpacing={run.tracking} htmlLetterSpacingOffset={0}
                />
            ))}
            {layout.links.map(link => <PublicationLink key={link.href} link={link} ready={ready} section={section} />)}
        </>
    );
}
