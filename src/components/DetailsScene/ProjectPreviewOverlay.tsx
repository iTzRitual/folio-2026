"use client";

import { PortfolioHtml } from "../PortfolioHtml";
import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import * as THREE from "three";
import {
    PROJECT_LOOP_SOURCES,
    PROJECT_PREVIEW_SOURCES,
    projectsData,
} from "@/data/content";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { applyCurlShader } from "@/lib/detailsCurl";
import { projectGlitchShader } from "@/lib/projectGlitch";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useOpenCaseStudy } from "@/context/CaseStudyContext";
import { useSweptColor } from "@/context/ThemeContext";
import {
    useHoveredPreview,
    useProjectHoverActions,
} from "@/context/ProjectHoverContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { projectReel } from "@/lib/mobileComposition";
import { CONFIG } from "@/config/constants";
/**
 * Written every frame from the plate's own travel. Module scope because there
 * is exactly one preview plate, matching how the details curl shares its
 * uniforms.
 */
const previewUniforms = {
    /** Signed lag of the plate's centre on each axis, in local units. */
    uPreviewBend: { value: new THREE.Vector2() },
    /** Signed per-channel UV split on each axis. */
    uPreviewSplit: { value: new THREE.Vector2() },
    /** Glitch intensity: slice offset, extra split and band flicker. */
    uPreviewGlitch: { value: 0 },
    /** How much of the band pattern has snapped in, 0→1. */
    uPreviewReveal: { value: 0 },
    uPreviewTime: { value: 0 },
    /** Bands, peak slice offset, peak glitch split and reshuffle rate. */
    uPreviewGlitchParams: { value: new THREE.Vector4() },
    /** Tear room past each edge, in plate spans. */
    uPreviewBleed: {
        value: new THREE.Vector2(...CONFIG.projectPreview.GLITCH_BLEED),
    },
    /** What the plate is composited over, which the channel fringes stand on. */
    uPreviewBg: { value: new THREE.Color() },
};

const PREVIEW_WIN = /* glsl */ `
uniform vec2 uPreviewBleed;

vec2 previewWin(vec2 plateUv) {
  return plateUv * (1.0 + 2.0 * uPreviewBleed) - uPreviewBleed;
}
`;

const VERTEX_DEFS =
    /* glsl */ `
uniform vec2 uPreviewBend;
varying vec2 vPreviewWin;
` + PREVIEW_WIN;

// The edges lead and the middle trails on both axes, so the plate bows against
// the pointer instead of sliding rigidly. The sine carries on past the frame
// rather than being clamped there, so a torn band leaves along the bowed
// surface's own tangent instead of lying flat off a curved plate.
const VERTEX_BEND = /* glsl */ `
#include <begin_vertex>
{
  vec2 bendUv = previewWin(uv);
  transformed.y += uPreviewBend.y * sin(bendUv.x * 3.141592653589793);
  transformed.x += uPreviewBend.x * sin(bendUv.y * 3.141592653589793);
}
`;

const FRAGMENT_DEFS =
    /* glsl */ `
uniform vec2 uPreviewRadiusUv;
uniform vec2 uPreviewSplit;
uniform float uPreviewGlitch;
uniform float uPreviewReveal;
uniform float uPreviewTime;
uniform vec4 uPreviewGlitchParams;
uniform vec3 uPreviewBg;
varying vec2 vPreviewWin;

// Where each channel's own copy of the frame reaches, and their union. Nothing
// is drawn without a map, so an untextured plate stays off.
vec3 previewMask = vec3(0.0);
float previewCover = 0.0;

${projectGlitchShader}

float previewBand() {
  return floor(clamp(vPreviewWin.y, 0.0, 0.999) * uPreviewGlitchParams.x);
}

float previewSlice() {
  return projectGlitchSlice(previewBand(), uPreviewTime, uPreviewGlitch, uPreviewGlitchParams);
}

// Antialiased off the unsliced coordinate: fwidth of the sliced one would pick
// up the whole band step at every boundary and blur the edges that matter.
float previewWindow(vec2 p) {
  vec2 corner =
    max(abs(p - 0.5) - (0.5 - uPreviewRadiusUv), 0.0) / uPreviewRadiusUv;
  float dist = length(corner) - 1.0;
  vec2 aa = fwidth(vPreviewWin) / uPreviewRadiusUv;
  float edge = clamp(max(aa.x, aa.y), 1e-5, 0.5);
  return 1.0 - smoothstep(-edge, edge, dist);
}
` + PREVIEW_WIN;

// Channels smear along the direction of travel, strongest where the plate is
// bending hardest; the glitch cuts the image into bands and slides them apart.
// Each channel is masked by the frame it was sampled through, so the split
// carries the frame's edge with it and fringes past it rather than stopping.
const FRAGMENT_MAP = /* glsl */ `
#ifdef USE_MAP
{
  vec2 uv = vPreviewWin - vec2(previewSlice(), 0.0);
  vec2 profile = clamp(uv, 0.0, 1.0);
  vec2 offset = vec2(
    uPreviewSplit.x * sin(profile.y * 3.141592653589793)
      + uPreviewGlitch * uPreviewGlitchParams.z,
    uPreviewSplit.y * sin(profile.x * 3.141592653589793)
  );

  previewMask = vec3(
    previewWindow(uv + offset),
    previewWindow(uv),
    previewWindow(uv - offset)
  );
  previewCover = max(previewMask.r, max(previewMask.g, previewMask.b));

  vec4 centerSample = texture2D(map, uv);
  vec4 previewSample = vec4(
    texture2D(map, uv + offset).r,
    centerSample.g,
    texture2D(map, uv - offset).b,
    centerSample.a
  );
  #ifdef DECODE_VIDEO_TEXTURE
    previewSample = sRGBTransferEOTF(previewSample);
  #endif
  diffuseColor *= previewSample;
}
#endif
`;

// A channel the union covers but its own frame does not falls back to what the
// plate is standing on, which is the fringe. Alpha follows how many channels
// are actually there rather than the union, so a fringe stays translucent and
// what is really behind it survives instead of being replaced by the guess.
// Then the band reveal: every band carries its own threshold, so the plate
// snaps in and out strip by strip instead of fading.
const FRAGMENT_ALPHA = /* glsl */ `
{
  diffuseColor.rgb = mix(
    uPreviewBg,
    diffuseColor.rgb,
    previewMask / max(previewCover, 1e-4)
  );
  diffuseColor.a *= dot(previewMask, vec3(1.0 / 3.0));

  vec2 past = (abs(vPreviewWin - 0.5) - 0.5) / max(uPreviewBleed, vec2(1e-4));
  diffuseColor.a *= 1.0 - smoothstep(
    ${CONFIG.projectPreview.GLITCH_BLEED_SOLID.toFixed(2)},
    1.0,
    max(past.x, past.y)
  );
  diffuseColor.a *= step(previewHash(vec2(previewBand(), 7.13)) * 0.9, uPreviewReveal);
}
#include <opaque_fragment>
`;

function previewShader(radiusUv: { value: THREE.Vector2 }) {
    return (shader: THREE.WebGLProgramParametersWithUniforms) => {
        // First, so the bend lands inside the curl's own begin_vertex: the
        // plate bends for the pointer, then that bent shape rolls around the
        // sheet's fold. Without the curl's fade — the gradient scrim already
        // covers both ends, and the plate is meant to stay solid under it.
        applyCurlShader(shader, false);

        shader.uniforms.uPreviewRadiusUv = radiusUv;
        shader.uniforms.uPreviewBend = previewUniforms.uPreviewBend;
        shader.uniforms.uPreviewSplit = previewUniforms.uPreviewSplit;
        shader.uniforms.uPreviewGlitch = previewUniforms.uPreviewGlitch;
        shader.uniforms.uPreviewReveal = previewUniforms.uPreviewReveal;
        shader.uniforms.uPreviewTime = previewUniforms.uPreviewTime;
        shader.uniforms.uPreviewGlitchParams =
            previewUniforms.uPreviewGlitchParams;
        shader.uniforms.uPreviewBleed = previewUniforms.uPreviewBleed;
        shader.uniforms.uPreviewBg = previewUniforms.uPreviewBg;

        shader.vertexShader = VERTEX_DEFS + shader.vertexShader;
        shader.vertexShader = shader.vertexShader
            .replace(
                "void main() {",
                "void main() {\n  vPreviewWin = previewWin(uv);",
            )
            .replace("#include <begin_vertex>", VERTEX_BEND);

        shader.fragmentShader = FRAGMENT_DEFS + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader
            .replace("#include <map_fragment>", FRAGMENT_MAP)
            .replace("#include <opaque_fragment>", FRAGMENT_ALPHA);
    };
}

/**
 * Loads every project preview up front. Hovering a row must show the plate on
 * the same frame, and a texture fetch started then would arrive late.
 */
function useProjectPreviewTextures() {
    const [textures, setTextures] = useState<Record<string, THREE.Texture>>({});

    useEffect(() => {
        const loader = new THREE.TextureLoader();
        const loaded: Record<string, THREE.Texture> = {};
        let cancelled = false;

        for (const src of PROJECT_PREVIEW_SOURCES) {
            loader.load(src, (texture) => {
                if (cancelled) {
                    texture.dispose();
                    return;
                }
                texture.colorSpace = THREE.SRGBColorSpace;
                loaded[src] = texture;
                setTextures({ ...loaded });
            });
        }

        return () => {
            cancelled = true;
            for (const texture of Object.values(loaded)) texture.dispose();
        };
    }, []);

    return textures;
}

let loopVideo: HTMLVideoElement | null = null;
let loopVideoTexture: THREE.VideoTexture | null = null;

function ensureLoopVideo() {
    if (loopVideo) return loopVideo;

    const video = document.createElement("video");
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "none";

    const texture = new THREE.VideoTexture(video);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;

    loopVideo = video;
    loopVideoTexture = texture;
    return video;
}

/**
 * One shared <video>, repointed at whichever loop the hovered project owns.
 * Returns null until the element actually holds a frame: `play()` needs a few
 * hundred milliseconds to decode one, which lands inside the plate's own
 * entrance, and the still has to cover that gap.
 */
function useProjectLoopTexture(src: string | undefined) {
    // Which source has a frame on the texture, rather than a ready flag: the
    // answer is then derived per render, so switching projects un-readies the
    // loop without anything having to write the flag back.
    const request = useMemo(() => src ? { src } : null, [src]);
    const [loaded, setLoaded] = useState<typeof request>(null);

    useEffect(() => {
        if (!request) {
            loopVideo?.pause();
            return;
        }

        const video = ensureLoopVideo();
        const url = new URL(request.src, window.location.href).href;
        const onReady = () => {
            if (video.currentSrc === url && video.readyState >= video.HAVE_CURRENT_DATA) {
                setLoaded(request);
            }
        };
        const onError = () => setLoaded(null);
        const updatePlayback = () => {
            if (document.hidden) video.pause();
            else void video.play().catch(() => {});
        };
        video.addEventListener("loadeddata", onReady);
        // Re-entering an already decoded loop fires no load event, only this.
        video.addEventListener("playing", onReady);
        video.addEventListener("error", onError);
        const timer = window.setTimeout(() => {
            if (video.src !== url) video.src = url;
            document.addEventListener("visibilitychange", updatePlayback);
            updatePlayback();
        }, video.src === url ? 0 : CONFIG.projectPreview.PLAY_DELAY_MS);

        return () => {
            window.clearTimeout(timer);
            video.removeEventListener("loadeddata", onReady);
            video.removeEventListener("playing", onReady);
            video.removeEventListener("error", onError);
            document.removeEventListener("visibilitychange", updatePlayback);
            video.pause();
        };
    }, [request]);

    return request && loaded === request ? loopVideoTexture : null;
}

export function ProjectPreviewOverlay() {
    const { viewport, size } = useThree();
    const reel = projectReel(size.width, size.height);
    const { progressRef, revealProgressRef } = useHeroTransition();
    const prefersReducedMotion = usePrefersReducedMotion();
    const debug = useDebugSettings();
    const linkRef = useRef<HTMLAnchorElement>(null);
    const textures = useProjectPreviewTextures();
    const hoveredPreview = useHoveredPreview();
    const openIndex = useOpenCaseStudy();
    const { reelRef } = useProjectHoverActions();
    const [shownPreview, setShownPreview] = useState<string | null>(null);
    const wantedPreview = openIndex === null ? hoveredPreview : projectsData[openIndex].preview;
    const project = projectsData.find(item => item.preview === wantedPreview);
    if (wantedPreview && wantedPreview !== shownPreview) {
        setShownPreview(wantedPreview);
    }
    const active = wantedPreview !== null;

    // Dropped as soon as the hover ends: the exit glitch covers the plate
    // falling back to the still, and nothing is left decoding off screen.
    const loopSource = shownPreview ? PROJECT_LOOP_SOURCES[shownPreview] : undefined;
    const loopTexture = useProjectLoopTexture(active && !prefersReducedMotion ? loopSource : undefined);
    const stillTexture = shownPreview ? (textures[shownPreview] ?? null) : null;
    const plateTexture = loopTexture ?? stillTexture;

    const groupRef = useRef<THREE.Group>(null);
    const materialRef = useRef<THREE.MeshBasicMaterial>(null);
    const radiusUv = useMemo(() => ({ value: new THREE.Vector2(1, 1) }), []);
    const applyShader = useMemo(() => previewShader(radiusUv), [radiusUv]);

    const cfg = CONFIG.projectPreview;
    const tuning = debug.projectPreview;

    const width = reel.compact ? viewport.width * reel.previewWidth / size.width
        : viewport.width * cfg.WIDTH_FRACTION * tuning.sizeMult;
    const height = width / cfg.ASPECT;
    const bleedSpanX = 1 + 2 * cfg.GLITCH_BLEED[0];
    const bleedSpanY = 1 + 2 * cfg.GLITCH_BLEED[1];
    const plateWidth = width * bleedSpanX;
    const plateHeight = height * bleedSpanY;
    const plateSegmentsX = Math.round(cfg.BEND_SEGMENTS_X * bleedSpanX);
    const plateSegmentsY = Math.round(cfg.BEND_SEGMENTS_Y * bleedSpanY);
    const radius = Math.min(
        height * cfg.CORNER_RADIUS_MULT,
        width / 2,
        height / 2,
    );

    useLayoutEffect(() => {
        radiusUv.value.set(
            Math.max(radius / width, 1e-4),
            Math.max(radius / height, 1e-4),
        );
    }, [radiusUv, radius, width, height]);

    useLayoutEffect(() => {
        previewUniforms.uPreviewGlitchParams.value.set(
            cfg.GLITCH_BANDS,
            tuning.glitchSlice,
            tuning.glitchSplit,
            tuning.glitchHz,
        );
    }, [
        cfg.GLITCH_BANDS,
        tuning.glitchSlice,
        tuning.glitchSplit,
        tuning.glitchHz,
    ]);

    // Swapping the map in and out of null changes the program.
    useLayoutEffect(() => {
        if (materialRef.current) materialRef.current.needsUpdate = true;
    }, [plateTexture]);

    useSweptColor(
        "bg",
        groupRef,
        useCallback((hex: string) => {
            previewUniforms.uPreviewBg.value.set(hex);
        }, []),
    );

    const proxy = useRef({ reveal: 0, glitch: 0, opacity: 0, scale: 1 });
    const motion = useRef({
        pointer: new THREE.Vector2(),
        velocity: new THREE.Vector2(),
        scrollY: 0,
    });

    useGSAP(() => {
        const state = proxy.current;
        gsap.killTweensOf(state);
        state.reveal = prefersReducedMotion ? 1 : state.reveal;
        state.glitch = 0;
        if (active && state.opacity === 0 && !prefersReducedMotion) state.scale = cfg.ENTER_SCALE_FROM;
        gsap.to(state, {
            reveal: active || prefersReducedMotion ? 1 : 0,
            scale: 1,
            opacity: active ? 1 : 0,
            duration: active ? cfg.ENTER_REVEAL_DURATION : cfg.EXIT_REVEAL_DURATION,
            ease: "power2.out",
        });
    }, { dependencies: [active, prefersReducedMotion] });

    useGSAP(() => {
        if (!active || prefersReducedMotion) return;
        gsap.fromTo(proxy.current, { glitch: 1 }, {
            glitch: 0,
            overwrite: "auto",
            duration: cfg.SWAP_GLITCH_DURATION,
            ease: "power2.out",
        });
    }, { dependencies: [shownPreview] });

    useFrame((state, delta) => {
        const group = groupRef.current;
        if (!group) return;
        const dt = Math.min(delta, 1 / 30);
        const values = proxy.current;
        const control = caseStudyStage.plate;
        const cursor = reelRef.current;
        const placed = control.mode === "placed";
        const move = motion.current;
        const scrollY = window.scrollY;
        const targetWidth = cursor.width || width;
        const previewWidth = Math.round(targetWidth * size.width / viewport.width);

        if (placed) group.position.set(control.x, control.y, control.z);
        else group.position.set(cursor.x, cursor.y, CONFIG.scene.DETAILS_GROUP_Z);
        caseStudyStage.pose.copy(group.position);
        group.scale.setScalar(control.width > 0
            ? control.width / width
            : values.scale * (placed ? 1 : targetWidth / width));

        const link = linkRef.current;
        if (link) {
            const hidden = placed || !active || values.opacity < .1 || progressRef.current < .99 ||
                revealProgressRef.current > .001 || caseStudyStage.progress > .001;
            if (link.inert !== hidden) link.inert = hidden;
            if (link.hidden !== hidden) link.hidden = hidden;
            if (link.style.width !== `${previewWidth}px`) {
                link.style.width = `${previewWidth}px`;
                link.style.height = `${previewWidth / cfg.ASPECT}px`;
            }
        }

        const sheetTravel = cfg.SCROLL_BEND_WEIGHT * (scrollY - move.scrollY) / state.size.height;
        const rawX = (state.pointer.x - move.pointer.x) / Math.max(dt, 1e-4);
        const rawY =
            (state.pointer.y - move.pointer.y + sheetTravel) /
            Math.max(dt, 1e-4);
        move.pointer.set(state.pointer.x, state.pointer.y);
        move.scrollY = scrollY;

        // Chasing the raw reading rounds off the spikes on the way in and lets
        // the plate spring back on its own once the pointer settles.
        move.velocity.set(
            THREE.MathUtils.damp(
                move.velocity.x,
                rawX,
                tuning.velocitySmoothing,
                dt,
            ),
            THREE.MathUtils.damp(
                move.velocity.y,
                rawY,
                tuning.velocitySmoothing,
                dt,
            ),
        );

        // Not the reveal: that one steps, and the bend would step with it.
        const presence = prefersReducedMotion
            ? 0
            : values.opacity * control.follow;
        const travelX =
            THREE.MathUtils.clamp(
                move.velocity.x / tuning.velocityFullScale,
                -1,
                1,
            ) * presence;
        const travelY =
            THREE.MathUtils.clamp(
                move.velocity.y / tuning.velocityFullScale,
                -1,
                1,
            ) * presence;

        // Negated: the centre lags behind, so it trails the direction of travel.
        previewUniforms.uPreviewBend.value.set(
            -travelX * tuning.bendMult * width,
            -travelY * tuning.bendMult * height,
        );
        previewUniforms.uPreviewSplit.value.set(
            travelX * tuning.aberrationMult,
            travelY * tuning.aberrationMult,
        );
        previewUniforms.uPreviewReveal.value = values.reveal;
        previewUniforms.uPreviewGlitch.value = tuning.pinGlitch
            ? tuning.pinnedGlitch
            : values.glitch;
        previewUniforms.uPreviewTime.value = state.clock.elapsedTime;

        group.visible = values.opacity > 1e-3 && plateTexture !== null;
        if (materialRef.current) materialRef.current.opacity = values.opacity;
    });

    return (
        <group
            ref={groupRef}
            position={[0, 0, CONFIG.scene.DETAILS_GROUP_Z]}
            visible={false}
        >
            <mesh renderOrder={cfg.RENDER_ORDER} raycast={() => null}>
                <planeGeometry
                    args={[
                        plateWidth,
                        plateHeight,
                        plateSegmentsX,
                        plateSegmentsY,
                    ]}
                />
                <meshBasicMaterial
                    ref={materialRef}
                    map={plateTexture}
                    toneMapped={false}
                    transparent
                    opacity={0}
                    depthTest={false}
                    depthWrite={false}
                    onBeforeCompile={applyShader}
                />
            </mesh>

            {project && openIndex === null && (
                <PortfolioHtml center>
                    <a ref={linkRef} data-project-preview={project.slug} className="scene-focus pointer-events-auto cursor-pointer block"
                        aria-label={`Play ${project.title} preview`} href={project.loop} target="_blank"
                        rel="noopener noreferrer" />
                </PortfolioHtml>
            )}
        </group>
    );
}
