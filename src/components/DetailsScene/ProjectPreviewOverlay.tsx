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
    caseStudies,
    PROJECT_LOOP_SOURCES,
    PROJECT_PREVIEW_SOURCES,
    projectsData,
} from "@/data/content";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { curlUniforms } from "@/lib/detailsCurl";
import { projectLinkTransform, projectOffset, projectPlayback, projectPose } from "@/lib/projectFlight";
import { createProjectFrame, filmVisibility, frameFragment, frameVertex } from "@/lib/projectFrame";
import { advanceEntrance, galleryExposure, projectProjection } from "@/lib/projectGallery";
import { projectSignal, signalDefines } from "@/lib/projectSignal";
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
export const createPreviewUniforms = () => ({
    uSignal: { value: 1 },
    uSignalInk: { value: new THREE.Color(CONFIG.projectGallery.SIGNAL_INK) },
    uFilmTint: { value: new THREE.Color() },
    uFilmBox: { value: new THREE.Vector4() },
    uFilmFold: { value: new THREE.Vector4() },
    uFilmLight: { value: new THREE.Vector2() },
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
});

const previewUniforms = createPreviewUniforms();

const glowUniforms = {
    uFilmTint: previewUniforms.uFilmTint,
    uFold: curlUniforms.uCurlFoldY,
    uRadius: curlUniforms.uCurlRadius,
    uStrength: { value: 0 },
};

const glowVertex = /* glsl */ `
varying vec2 vUv;
varying float vHeight;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vUv = uv;
  vHeight = world.y;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const glowFragment = /* glsl */ `
varying vec2 vUv;
varying float vHeight;
uniform vec3 uFilmTint;
uniform float uFold;
uniform float uRadius;
uniform float uStrength;

void main() {
  vec2 p = (vUv - .5) * 2.0;
  float falloff = 1.0 - smoothstep(.18, .99, length(p));
  float soft = 1.0 - smoothstep(uFold - uRadius * 1.65, uFold + uRadius * .72, vHeight);
  float opacity = falloff * falloff * uStrength * soft;
  gl_FragColor = vec4(uFilmTint, opacity * .15);
  #include <colorspace_fragment>
}
`;

const PREVIEW_WIN = /* glsl */ `
uniform vec2 uPreviewBleed;

vec2 previewWin(vec2 plateUv) {
  return plateUv * (1.0 + 2.0 * uPreviewBleed) - uPreviewBleed;
}
`;

const VERTEX_DEFS =
    /* glsl */ `
uniform vec2 uPreviewBend;
varying vec3 vFilmPosition;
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
#ifdef CV_HUD
uniform sampler2D uPreviewHud;
#endif
#ifdef PROJECT_SIGNAL
uniform float uSignal;
uniform vec3 uSignalInk;
#endif
uniform vec3 uFilmTint;
${filmVisibility}
uniform vec2 uFilmLight;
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
  #ifdef CV_HUD
    vec4 panel = texture2D(uPreviewHud, uv);
    vec2 edge = abs(uv - .5);
    panel.a *= 1.0 - step(.5, max(edge.x, edge.y));
    uv = (uv - .5) / vec2(CV_MEDIA_WIDTH, CV_MEDIA_HEIGHT) + .5;
  #endif
  vec2 sourceUv = uv;
  #ifdef CV_EDGE
    float strength;
    uv.x += filmNoise(uv, strength);
    vec2 dispersion;
    sourceUv = filmLens(uv, dispersion, strength);
    edgeUv = uv;
    edgeStrength = strength;
  #endif
  vec4 previewSample = texture2D(map, sourceUv);
  float mask = previewWindow(uv);
  previewMask = vec3(mask);
  previewCover = mask;
  if (dot(abs(uPreviewSplit), vec2(1.0)) + uPreviewGlitch * uPreviewGlitchParams.z > 1e-5) {
    vec2 offset = uPreviewSplit * sin(clamp(uv.yx, 0.0, 1.0) * 3.141592653589793);
    offset.x += uPreviewGlitch * uPreviewGlitchParams.z;
    #ifdef CV_EDGE
      offset += dispersion;
    #endif
    previewMask.rb = vec2(previewWindow(uv + offset), previewWindow(uv - offset));
    previewCover = max(previewMask.r, max(mask, previewMask.b));
    previewSample.r = texture2D(map, sourceUv + offset).r;
    previewSample.b = texture2D(map, sourceUv - offset).b;
  }
  #ifdef DECODE_VIDEO_TEXTURE
    previewSample = sRGBTransferEOTF(previewSample);
  #endif
  #ifdef CV_HUD
    previewSample.rgb = mix(panel.rgb, previewSample.rgb, previewMask);
    previewCover = max(previewCover, panel.a);
    previewMask = vec3(previewCover);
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
  #ifdef CV_EDGE
    vec3 surface = outgoingLight;
  #endif
  outgoingLight = mix(
    uPreviewBg,
    outgoingLight,
    previewMask / max(previewCover, 1e-4)
  );
  diffuseColor.a *= dot(previewMask, vec3(1.0 / 3.0));
  #ifdef CV_EDGE
    filmFinish(edgeUv, surface, edgeStrength, outgoingLight, diffuseColor.a);
  #endif

  if (uFilmBox.w > 0.0) {
    diffuseColor.a *= filmVisibility();
    vec2 p = vPreviewWin - .5;
    float edgeLight = .5 + .5 * sin(p.x * 6.0 + p.y * 3.0 + uFilmLight.x * 2.0);
    float rim = 1.0 - previewWindow(p * vec2(1.006, 1.0096) + .5);
    float ray = 1.0 - smoothstep(0.0, .45, abs(p.x - p.y * .24 - uFilmLight.x));
    vec3 shine = mix(uFilmTint, vec3(1.0), .54);
    outgoingLight += shine * (rim * (.025 + edgeLight * .15) + ray * ray * uFilmLight.y);
  }

  vec2 past = (abs(vPreviewWin - 0.5) - 0.5) / max(uPreviewBleed, vec2(1e-4));
  diffuseColor.a *= 1.0 - smoothstep(
    ${CONFIG.projectPreview.GLITCH_BLEED_SOLID.toFixed(2)},
    1.0,
    max(past.x, past.y)
  );
  diffuseColor.a *= step(previewHash(vec2(previewBand(), 7.13)) * 0.9, uPreviewReveal);
  ${projectSignal}
}
#include <opaque_fragment>
`;

export function previewShader(
    radiusUv: { value: THREE.Vector2 },
    uniforms = previewUniforms,
    surface = "",
) {
    return (shader: THREE.WebGLProgramParametersWithUniforms) => {
        Object.assign(shader.uniforms, uniforms, { uPreviewRadiusUv: radiusUv });

        shader.vertexShader = VERTEX_DEFS + shader.vertexShader;
        shader.vertexShader = shader.vertexShader
            .replace(
                "void main() {",
                "void main() {\n  vPreviewWin = previewWin(uv);",
            )
            .replace("#include <begin_vertex>", VERTEX_BEND)
            .replace("#include <project_vertex>", `#include <project_vertex>
                vec3 filmWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
                vFilmPosition = vec3(filmWorld.xy, cameraPosition.z - filmWorld.z);`);

        shader.fragmentShader = FRAGMENT_DEFS + surface + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader
            .replace("#include <map_fragment>", FRAGMENT_MAP)
            .replace("#include <opaque_fragment>", FRAGMENT_ALPHA);
    };
}

/**
 * Loads every project preview up front. Hovering a row must show the plate on
 * the same frame, and a texture fetch started then would arrive late.
 */
export function useProjectPreviewTextures(sources: readonly string[] = PROJECT_PREVIEW_SOURCES) {
    const [textures, setTextures] = useState<Record<string, THREE.Texture>>({});

    useEffect(() => {
        const loader = new THREE.TextureLoader();
        const loaded: Record<string, THREE.Texture> = {};
        let cancelled = false;

        for (const src of sources) {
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
    }, [sources]);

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
export function useProjectLoopTexture(src: string | undefined) {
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

const caseStudyPreviews = caseStudies.map(study => study.preview);

type ProjectPanel = THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
type ProjectFrame = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

export function ProjectPreviewOverlay({ signal }: { signal: boolean }) {
    const { viewport, size } = useThree();
    const reel = projectReel(size.width, size.height);
    const { progressRef, revealProgressRef } = useHeroTransition();
    const prefersReducedMotion = usePrefersReducedMotion();
    const debug = useDebugSettings();
    const links = useRef<HTMLDivElement>(null);
    const textures = useProjectPreviewTextures(caseStudyPreviews);
    const hoveredPreview = useHoveredPreview();
    const openIndex = useOpenCaseStudy();
    const { reelRef } = useProjectHoverActions();
    const [playingIndex, setPlayingIndex] = useState(-1);
    const study = openIndex === null ? null : caseStudies[openIndex];
    const project = study ?? projectsData.find(item => item.preview === hoveredPreview);
    const active = !!project;
    const loopIndex = openIndex ?? playingIndex;
    const loopSource = study?.loop ?? PROJECT_LOOP_SOURCES[projectsData[playingIndex]?.preview];
    const loopTexture = useProjectLoopTexture(active && !prefersReducedMotion ? loopSource : undefined);
    const groupRef = useRef<THREE.Group>(null);
    const rig = useRef<THREE.Group>(null);
    const panels = useRef<(ProjectPanel | null)[]>([]);
    useLayoutEffect(() => {
        if (!loopTexture) return;
        const material = panels.current[loopIndex]?.material;
        if (!material) return;
        material.needsUpdate = true;
        return () => { material.needsUpdate = true; };
    }, [loopIndex, loopTexture]);
    const radiusUv = useMemo(() => ({ value: new THREE.Vector2(1, 1) }), []);
    const applyShader = useMemo(() => previewShader(radiusUv), [radiusUv]);

    const cfg = CONFIG.projectPreview;
    const tuning = debug.projectPreview;

    const width = reel.compact ? viewport.width * reel.previewWidth / size.width
        : viewport.width * cfg.WIDTH_FRACTION * tuning.sizeMult;
    const height = width / cfg.ASPECT;
    const frameGeometry = useMemo(() => createProjectFrame(width), [width]);
    useEffect(() => () => frameGeometry.dispose(), [frameGeometry]);
    const frames = useRef<(ProjectFrame | null)[]>([]);
    const frameUniforms = useMemo(() => caseStudies.map(() => ({ ...previewUniforms, uOpacity: { value: 0 } })), []);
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

    const tints = useMemo(() => caseStudies.map(item => new THREE.Color(CONFIG.projectFlight.TINTS[item.slug])), []);
    const glow = useRef<THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>>(null);

    useSweptColor(
        "bg",
        groupRef,
        useCallback((hex: string) => {
            previewUniforms.uPreviewBg.value.set(hex);
        }, []),
    );

    const entrance = useRef(0);
    const proxy = useRef({ reveal: 0, opacity: 0, scale: 1 });
    const motion = useRef({
        pointer: new THREE.Vector2(),
        velocity: new THREE.Vector2(),
        scrollY: 0,
        aim: new THREE.Vector2(),
        focus: 0,
    });

    useGSAP(() => {
        const state = proxy.current;
        gsap.killTweensOf(state);
        state.reveal = prefersReducedMotion ? 1 : state.reveal;
        if (active && state.opacity === 0 && !prefersReducedMotion) state.scale = cfg.ENTER_SCALE_FROM;
        gsap.to(state, {
            reveal: active || prefersReducedMotion ? 1 : 0,
            scale: 1,
            opacity: active ? 1 : 0,
            duration: prefersReducedMotion ? 0 : active ? cfg.ENTER_REVEAL_DURATION : cfg.EXIT_REVEAL_DURATION,
            ease: "power2.out",
        });
    }, { dependencies: [active, prefersReducedMotion] });

    useFrame((state, delta) => {
        const group = groupRef.current;
        const mount = rig.current;
        if (!group || !mount) return;
        const dt = Math.min(delta, 1 / 30);
        const values = proxy.current;
        const control = caseStudyStage.plate;
        const cursor = reelRef.current;
        const placed = control.mode === "placed";
        const move = motion.current;
        const scrollY = window.scrollY;
        const targetWidth = cursor.width || width;
        const units = size.width / viewport.width;
        const cameraDistance = CONFIG.scene.CAMERA_REST_Z - CONFIG.scene.DETAILS_GROUP_Z;

        const boot = signal && !placed && openIndex === null;
        if (boot) {
            const film = targetWidth * units * projectProjection / cfg.ASPECT;
            const y = size.height / 2 - cursor.y * units * projectProjection - film / 2;
            const edge = size.height / 2 - curlUniforms.uCurlFoldY.value * units * projectProjection;
            const visible = active ? galleryExposure(y, film, edge, size.height) : 0;
            entrance.current = advanceEntrance(entrance.current, visible, delta, prefersReducedMotion || cursor.keyboard, true);
        }
        const phase = boot ? entrance.current : 1;
        previewUniforms.uSignal.value = phase;
        const lit = phase === 1 ? 1 : THREE.MathUtils.smoothstep(phase, .32, CONFIG.projectGallery.SIGNAL_SETTLE);
        const scale = boot ? 1 : values.scale;
        const opacity = boot ? Number(phase > 0) : values.opacity;
        if (placed) group.position.set(control.x, control.y, control.z);
        else group.position.set(cursor.x, cursor.y, CONFIG.scene.DETAILS_GROUP_Z);
        caseStudyStage.pose.copy(group.position);
        group.scale.setScalar(control.width > 0
            ? control.width / width
            : scale * (placed ? 1 : targetWidth / width));

        const nextLoop = phase > 0 ? projectPlayback(playingIndex, cursor.index, cursor.flight) : -1;
        if (nextLoop !== playingIndex) setPlayingIndex(nextLoop);
        group.visible = opacity > 1e-3;
        const clip = links.current;
        if (!group.visible) {
            if (clip) clip.hidden = true;
            move.pointer.copy(state.pointer);
            move.velocity.set(0, 0);
            move.scrollY = scrollY;
            return;
        }

        mount.matrix.identity();
        if (!placed) {
            mount.matrix.elements[8] = -cursor.x / cameraDistance;
            mount.matrix.elements[9] = -cursor.y / cameraDistance;
        }
        mount.matrixWorldNeedsUpdate = true;

        const F = CONFIG.projectFlight;
        const still = prefersReducedMotion || placed || openIndex !== null;
        const focus = openIndex ?? (cursor.flight.focus >= 0 ? cursor.flight.focus : move.focus);
        const speed = cursor.keyboard || still ? 0 : Math.min(1, Math.abs(focus - move.focus) / Math.max(dt * 6, .001));
        move.focus = focus;
        const usePointer = !still && !reel.compact;
        const pointerX = (state.pointer.x * viewport.width / 2 - cursor.x) / targetWidth;
        const pointerY = (state.pointer.y * viewport.height / 2 - cursor.y) / targetWidth;
        const reach = 1 - THREE.MathUtils.smoothstep(Math.hypot(pointerX, pointerY), .45, 1.15);
        move.aim.x = THREE.MathUtils.damp(move.aim.x, usePointer ? pointerX * reach * 2 : 0, F.POINTER_EASE, dt);
        move.aim.y = THREE.MathUtils.damp(move.aim.y, usePointer ? pointerY * reach * 2 : 0, F.POINTER_EASE, dt);
        const radius = curlUniforms.uCurlRadius.value;
        const fold = curlUniforms.uCurlFoldY.value;
        previewUniforms.uFilmFold.value.set(fold, fold + .84 * radius, cameraDistance, reel.compact ? .39 : .55);
        previewUniforms.uFilmBox.value.set(cursor.x, cursor.y, targetWidth, placed ? 0 : 1);
        previewUniforms.uFilmLight.value.set(.42 + move.aim.x * .27 - speed * .74, .0008 + speed * .024);
        const pair = openIndex === null && cursor.flight.shortcut;
        const low = pair ? pair.from : Math.floor(focus);
        const high = pair ? pair.to : Math.min(low + 1, tints.length - 1);
        const mix = pair ? Math.abs(projectOffset(cursor.flight, low)) : focus - low;
        previewUniforms.uFilmTint.value.lerpColors(tints[low], tints[high], mix);
        const halo = glow.current;
        if (halo) {
            halo.visible = !placed;
            halo.material.uniforms.uStrength.value = opacity * lit * (.83 + speed * .17);
        }

        const lens = CONFIG.scene.CAMERA_REST_Z * units;
        const px = Math.round(targetWidth * scale * lens / cameraDistance * 100) / 100;
        if (clip) {
            const hidden = placed || !active || opacity < F.LINK_OPACITY || progressRef.current < .99 ||
                phase < CONFIG.projectGallery.SIGNAL_LINK_READY ||
                revealProgressRef.current > .001 || caseStudyStage.progress > .001;
            if (clip.hidden !== hidden) clip.hidden = hidden;
            const height = px / cfg.ASPECT;
            if (clip.style.width !== `${px}px`) {
                clip.style.width = `${px}px`;
                clip.style.height = `${height}px`;
            }
            const top = Math.max(-height / 2, height / 2 + (cursor.y - fold) * lens / cameraDistance);
            const mask = `inset(${Math.ceil(top)}px -50% -50%)`;
            if (clip.style.clipPath !== mask) clip.style.clipPath = mask;
        }

        for (let i = 0; i < panels.current.length; i++) {
            const panel = panels.current[i];
            if (!panel) continue;
            const offset = pair ? projectOffset(cursor.flight, i) : i - focus;
            panel.visible = Math.abs(offset) < F.HIDE_AT && !!panel.material.map;
            const link = clip?.children[i] as HTMLAnchorElement | undefined;
            if (!panel.visible) {
                if (link && !link.hidden) link.hidden = true;
                continue;
            }
            const pose = projectPose(offset, move.aim.x, move.aim.y, reel.compact, still);
            if (boot && phase < 1) {
                pose.yaw *= lit;
                pose.pitch *= lit;
                pose.roll *= lit;
                pose.z -= .21 * (1 - lit);
            }
            panel.position.set(pose.x * width, pose.y * width, pose.z * width);
            panel.rotation.set(pose.pitch, pose.yaw, pose.roll, "YXZ");
            panel.material.opacity = opacity * pose.opacity;
            panel.renderOrder = cfg.RENDER_ORDER - Math.abs(offset);
            const frame = frames.current[i];
            if (frame) {
                frame.visible = !placed && phase > CONFIG.projectGallery.SIGNAL_LINK_READY;
                frame.renderOrder = panel.renderOrder - .001;
                frame.material.uniforms.uOpacity.value = panel.material.opacity * (boot
                    ? THREE.MathUtils.smoothstep(phase, CONFIG.projectGallery.SIGNAL_LINK_READY, .94) : values.reveal);
            }
            if (link) {
                const center = cursor.y + pose.y * targetWidth * cameraDistance / (cameraDistance - pose.z * targetWidth);
                const hidden = panel.material.opacity < F.LINK_OPACITY || center > fold || center < -viewport.height / 2;
                if (link.hidden !== hidden) link.hidden = hidden;
                if (hidden) continue;
                const transform = projectLinkTransform(pose, px, lens);
                if (link.style.transform !== transform) link.style.transform = transform;
                const order = String(Math.round(panel.renderOrder * 1000));
                if (link.style.zIndex !== order) link.style.zIndex = order;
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
            : opacity * control.follow * reach * lit;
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
        const split = usePointer ? tuning.aberrationMult : 0;
        previewUniforms.uPreviewSplit.value.set(travelX * split, travelY * split);
        previewUniforms.uPreviewReveal.value = boot ? 1 : values.reveal;
        previewUniforms.uPreviewGlitch.value = tuning.pinGlitch
            ? tuning.pinnedGlitch
            : usePointer ? speed * .1 + (1 - lit) * .17 : 0;
        previewUniforms.uPreviewTime.value = state.clock.elapsedTime;
    });

    return (
        <group
            ref={groupRef}
            position={[0, 0, CONFIG.scene.DETAILS_GROUP_Z]}
            visible={false}
        >
            <mesh ref={glow} scale={[width * 2, height * 2.4, 1]} renderOrder={cfg.RENDER_ORDER - 2} raycast={() => null}>
                <circleGeometry args={[.5, 32]} />
                <shaderMaterial uniforms={glowUniforms} vertexShader={glowVertex} fragmentShader={glowFragment}
                    transparent depthTest={false} depthWrite={false} toneMapped={false} />
            </mesh>
            <group ref={rig} matrixAutoUpdate={false}>
                {caseStudies.map((item, index) => {
                    if (index >= projectsData.length && index !== openIndex) return null;
                    const texture = (index === loopIndex && loopTexture) || textures[item.preview];
                    return (
                        <mesh key={item.slug} ref={(panel: ProjectPanel | null) => { panels.current[index] = panel; }}
                            visible={false} raycast={() => null}>
                            <planeGeometry args={[plateWidth, plateHeight, plateSegmentsX, plateSegmentsY]} />
                            <meshBasicMaterial
                                map={texture ?? null} toneMapped={false} transparent
                                defines={signal ? signalDefines : undefined}
                                opacity={0} depthTest={false} depthWrite={false}
                                onBeforeCompile={applyShader}
                            />
                            <mesh geometry={frameGeometry} raycast={() => null}
                                ref={(frame: ProjectFrame | null) => { frames.current[index] = frame; }}>
                                <shaderMaterial vertexShader={frameVertex} fragmentShader={frameFragment}
                                    uniforms={frameUniforms[index]}
                                    transparent depthWrite={false} depthTest={false} toneMapped={false} />
                            </mesh>
                        </mesh>
                    );
                })}
            </group>

            {project && openIndex === null && (
                <PortfolioHtml center style={{ pointerEvents: "none" }}>
                    <div ref={links} className="relative pointer-events-none">
                        {projectsData.map(item => (
                            <a key={item.slug} data-project-film={item.slug} hidden
                                data-project-preview={item === project ? item.slug : undefined}
                                tabIndex={item === project ? 0 : -1}
                                className="scene-focus pointer-events-auto cursor-pointer absolute inset-0"
                                aria-label={`Play ${item.title} preview`} href={item.loop} target="_blank"
                                rel="noopener noreferrer" />
                        ))}
                    </div>
                </PortfolioHtml>
            )}
        </group>
    );
}
