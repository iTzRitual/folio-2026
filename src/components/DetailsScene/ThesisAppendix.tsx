"use client";

import { Text } from "@react-three/drei";
import { useCallback, useEffect, useRef, useState } from "react";
import { MathUtils, ShaderChunk, SRGBColorSpace, VideoTexture, type Group, type Mesh, type MeshBasicMaterial, type WebGLProgramParametersWithUniforms } from "three";
import { CONFIG, FONTS } from "@/config/constants";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSweptColor } from "@/context/ThemeContext";
import { thesisAppendix } from "@/data/content";
import { LINK_ARROW_URL, useColorTexture } from "@/hooks/useColorTexture";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { applyCurlShader } from "@/lib/detailsCurl";
import type { Publication } from "@/lib/qualificationsLayout";
import { ControllerFilm } from "../ControllerFilm";
import { PortfolioHtml } from "../PortfolioHtml";
import { useCurlFade } from "./useCurlFade";

type Layout = NonNullable<Publication["appendix"]>;
const A = CONFIG.qualifications.APPENDIX;
const tracking = CONFIG.experience.NAME_TRACKING;
const { project, label, href, description } = thesisAppendix;

function ease(t: number) {
    return 1 - (1 - MathUtils.clamp(t, 0, 1)) ** 3;
}

function filmShader(shader: WebGLProgramParametersWithUniforms, radius: { value: number }) {
    applyCurlShader(shader);
    shader.uniforms.uCorner = radius;
    shader.fragmentShader = "uniform float uCorner;\n" + shader.fragmentShader.replace("#include <map_fragment>", `
        vec2 contentUv = (vMapUv - 0.5) / ${1 - A.INSET * 2} + 0.5;
        ${ShaderChunk.map_fragment.replaceAll("vMapUv", "contentUv")}
        if (max(abs(contentUv.x - 0.5), abs(contentUv.y - 0.5)) > .5) diffuseColor.rgb = vec3(1.0);
        vec2 edge = abs(vMapUv - 0.5) - 0.5;
        vec2 d = edge * vec2(${A.ASPECT}, 1.0) + uCorner;
        float dist = length(max(d, 0.0)) - uCorner;
        float aa = max(fwidth(dist), 0.0001);
        diffuseColor.a *= 1.0 - smoothstep(-aa, aa, dist);
    `);
}

export function ThesisAppendix({ layout, ready, delay }: { layout: Layout; ready: boolean; delay: number }) {
    const { pxTo3DWidth: unit, pxTo3DHeight: vertical } = useHeroLayout();
    const { x, y, width, height, size, labelWidth, expanded, drop, note, noteSize } = layout;
    const reduce = usePrefersReducedMotion();
    const poster = useColorTexture(project.preview);
    const arrow = useColorTexture(LINK_ARROW_URL);
    const movie = useRef<VideoTexture | null>(null);
    const card = useRef<Mesh>(null);
    const paper = useRef<MeshBasicMaterial>(null);
    const blurb = useRef<Group>(null);
    const prompt = useRef<Group>(null);
    const promptInk = useRef<(MeshBasicMaterial | null)[]>([]);
    const blurbInk = useRef<(MeshBasicMaterial | null)[]>([]);
    const corner = useRef({ value: A.RADIUS * A.ASPECT / width });
    const compile = useCallback((shader: WebGLProgramParametersWithUniforms) => filmShader(shader, corner.current), []);
    const [intent, setIntent] = useState<"hover" | "focus" | null>(null);
    const expand = expanded > width;
    const active = expand && intent !== null;
    const elapsed = useRef(0);
    const motion = useRef({ target: false, from: 0, progress: 0, time: 0 });
    const textHeight = noteSize * (note.length * A.NOTE_LINE + A.NOTE_GAP);
    const onVideo = useCallback((clip: HTMLVideoElement) => {
        const texture = new VideoTexture(clip);
        texture.colorSpace = SRGBColorSpace;
        movie.current = texture;
        return () => {
            movie.current = null;
            texture.dispose();
        };
    }, []);

    useEffect(() => {
        if (!active) return;
        const dismiss = (event: KeyboardEvent) => {
            if (event.key === "Escape") setIntent(null);
        };
        document.addEventListener("keydown", dismiss);
        return () => document.removeEventListener("keydown", dismiss);
    }, [active]);

    const { groupRef, twinRef } = useCurlFade((visible, delta) => {
        if (!ready || !card.current || !paper.current || !blurb.current || !prompt.current) return;
        if (!elapsed.current && visible < CONFIG.detailsReveal.MIN_VISIBLE_OPACITY) return;
        const dt = Math.min(delta, CONFIG.detailsReveal.MAX_FRAME_DELTA);
        elapsed.current += dt;
        const opacity = reduce ? 1 : MathUtils.clamp((elapsed.current - delay) / CONFIG.copy.DURATION, 0, 1);
        const state = motion.current;
        if (state.target !== active) {
            state.target = active;
            state.from = state.progress;
            state.time = 0;
        }
        state.time += dt;
        const t = reduce ? 1 : ease(state.time / (active ? A.ENTER : A.EXIT));
        state.progress = MathUtils.lerp(state.from, active ? 1 : 0, t);
        const w = MathUtils.lerp(width, expanded, state.progress);
        const h = w / A.ASPECT;
        const offset = drop * state.progress;
        card.current.scale.set(w * unit, h * vertical, 1);
        card.current.position.set((width - w / 2) * unit, -(offset + h / 2) * vertical, 0);
        corner.current.value = MathUtils.lerp(A.RADIUS, A.OPEN_RADIUS, state.progress) / h;
        paper.current.opacity = opacity;
        const clip = movie.current;
        const map = clip && !clip.image.error && clip.image.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA ? clip : poster;
        if (paper.current.map !== map) {
            paper.current.map = map;
            paper.current.needsUpdate = true;
        }

        const caption = Math.max(0, 1 - state.progress * 3);
        prompt.current.visible = caption > 0;
        prompt.current.position.y = -(height - size - (1 - caption) * size) * vertical;
        for (const ink of promptInk.current) if (ink) ink.opacity = opacity * caption;
        const noteFade = active ? reduce ? 1 : ease((state.time - A.DELAY) / A.REVEAL) : 0;
        blurb.current.visible = noteFade > 0;
        blurb.current.position.y = (textHeight - offset - A.RISE * (1 - noteFade)) * vertical;
        for (const ink of blurbInk.current) if (ink) ink.opacity = opacity * visible * noteFade;
    });
    const color = useSweptColor("textPrimary", groupRef, hex => {
        for (const ink of promptInk.current) ink?.color.set(hex);
        for (const ink of blurbInk.current) ink?.color.set(hex);
    });
    function ink(list: typeof promptInk, index: number, icon = false) {
        return <meshBasicMaterial ref={m => { list.current[index] = m; }} color={color} map={icon ? arrow : null}
            transparent opacity={0} toneMapped={false} depthWrite={false} onBeforeCompile={list === promptInk ? applyCurlShader : undefined} />;
    }
    const text = { font: FONTS.karlaLight, lineHeight: 1, letterSpacing: tracking, glyphGeometryDetail: CONFIG.detailsCurl.GLYPH_DETAIL };
    return (
        <group ref={groupRef} position={[x * unit, -y * vertical, 0]}>
            <group ref={prompt}>
                <Text {...text} fontSize={size * unit} anchorX="left" anchorY="top">
                    {label}{ink(promptInk, 0)}
                </Text>
                <mesh position={[(labelWidth + size * .58) * unit, -size * .5 * vertical, 0]}>
                    <planeGeometry args={[size * .56 * unit, size * .56 * vertical]} />
                    {ink(promptInk, 1, true)}
                </mesh>
                <mesh position={[labelWidth * unit / 2, -size * 1.06 * vertical, 0]}>
                    <planeGeometry args={[labelWidth * unit, 1.2 * vertical]} />
                    {ink(promptInk, 2)}
                </mesh>
            </group>
            <mesh ref={card} renderOrder={CONFIG.detailsCurl.EDGE_FADE_RENDER_ORDER - 1}>
                <planeGeometry args={[1, 1, 1, CONFIG.detailsCurl.GLYPH_DETAIL]} />
                <meshBasicMaterial ref={paper} map={poster} transparent opacity={0} depthWrite={false}
                    toneMapped={false} onBeforeCompile={compile} />
            </mesh>
            <group ref={blurb} renderOrder={CONFIG.detailsCurl.ABOVE_EDGE_FADE_RENDER_ORDER} position-x={(width - expanded) * unit}>
                {note.map((part, i) => (
                    <Text key={i} renderOrder={CONFIG.detailsCurl.ABOVE_EDGE_FADE_RENDER_ORDER} {...text} fontSize={noteSize * unit} anchorX="left" anchorY="top"
                        position-y={-i * noteSize * A.NOTE_LINE * vertical}>
                        {part}{ink(blurbInk, i)}
                    </Text>
                ))}
                <mesh position={[(expanded - noteSize * .5) * unit, -noteSize * ((note.length - 1) * A.NOTE_LINE + .5) * vertical, 0]}>
                    <planeGeometry args={[noteSize * .78 * unit, noteSize * .78 * vertical]} />
                    {ink(blurbInk, note.length, true)}
                </mesh>
            </group>
            <PortfolioHtml zIndexRange={[16777290, 16777285]}>
                <div ref={twinRef} className="relative">
                    <a href={href} target="_blank" rel="noopener noreferrer"
                        className="scene-focus absolute block pointer-events-auto cursor-pointer"
                        aria-label={label + " · " + project.title + " · Try it live, opens in a new tab"}
                        aria-describedby="appendix-description" data-reading-section="education" data-project-appendix={project.slug}
                        data-reading-offset={y + drop + expanded / A.ASPECT}
                        style={{
                            left: active ? width - expanded : 0, top: active ? Math.min(0, drop - textHeight) : 0,
                            width: active ? expanded : width, height: active ? expanded / A.ASPECT + Math.max(textHeight, drop) : height,
                        }}
                        onPointerEnter={event => {
                            if (expand && event.pointerType === "mouse" && !intent) setIntent("hover");
                        }}
                        onPointerLeave={() => { if (intent === "hover") setIntent(null); }}
                        onFocus={event => { if (expand && event.currentTarget.matches(":focus-visible")) setIntent("focus"); }}
                        onBlur={() => setIntent(null)}>
                        <span id="appendix-description" className="sr-only">{description}</span>
                        <span className="absolute inset-0 pointer-events-none opacity-0 overflow-hidden">
                            <ControllerFilm onVideo={onVideo} />
                        </span>
                    </a>
                </div>
            </PortfolioHtml>
        </group>
    );
}
