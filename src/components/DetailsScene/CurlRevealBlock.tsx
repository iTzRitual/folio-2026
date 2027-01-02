"use client";

import {
    createContext,
    useContext,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
    type RefObject,
} from "react";
import { wipePhase, wipeScale } from "@/lib/revealWipe";
import { useFrame } from "@react-three/fiber";
import { Vector2, Vector3, type Mesh, type MeshBasicMaterial } from "three";
import { curlDropOpacity, curlRiseOpacity } from "@/lib/detailsCurl";
import { CONFIG } from "@/config/constants";
import { STUDY_REVEAL } from "@/config/studyReveal";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";
import { mobileComposition } from "@/lib/mobileComposition";
import { useDesktopRevealStudy } from "./useCurlFade";
import { roundedCurlShader } from "@/lib/revealBlockShader";
import type { TextBounds } from "@/lib/textBounds";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

export function curlBlockRect(bounds: TextBounds) {
    const rawWidth = bounds.maxX - bounds.minX;
    const rawHeight = bounds.maxY - bounds.minY;
    const width = rawWidth * CONFIG.detailsReveal.BLOCK_WIDTH_MULT;
    const height = rawHeight * CONFIG.detailsReveal.BLOCK_HEIGHT_MULT;

    return {
        width,
        height,
        leftEdge: (bounds.minX + bounds.maxX) / 2 - width / 2,
        centerY: (bounds.minY + bounds.maxY) / 2,
    };
}

interface CurlRevealBlockProps {
    bounds: TextBounds;
    color: string;
    cornerRadius: number;
    direction: "leftToRight" | "rightToLeft";
    delay: number;
    duration: number;
    startTrigger: boolean;
    materialRef: RefObject<MeshBasicMaterial | null>;
    onHalfway: () => void;
    segments?: number;
    renderOrder?: number;
}

const ReflowContext = createContext(false);

export function RevealSection({ active, children }: { active: boolean; children: ReactNode }) {
    const { size: { width, height } } = useHeroLayout();
    const device = useDesktopRevealStudy()?.device;
    const compact = !!device && mobileComposition(width, height, device).compact;
    const [layout, setLayout] = useState({ width, compact, settled: false });
    const reflow = layout.width !== width || layout.compact !== compact;
    if (reflow && !layout.settled && (compact || layout.compact)) {
        setLayout({ width, compact, settled: active });
    }
    return <ReflowContext value={layout.settled}>{children}</ReflowContext>;
}

export function CurlRevealBlock(props: CurlRevealBlockProps) {
    const settled = useContext(ReflowContext);
    const { startTrigger, onHalfway } = props;
    useLayoutEffect(() => {
        if (settled && startTrigger) onHalfway();
    }, [settled, startTrigger, onHalfway]);

    // The wipe is one-shot. Leaving the mesh in the graph afterwards keeps it
    // in every frame's traversal and transparent sort for nothing.
    const [spent, setSpent] = useState(false);
    if (spent || settled || !startTrigger) return null;
    return <LineWipe {...props} finish={setSpent} />;
}

function LineWipe({
    bounds,
    color,
    cornerRadius,
    direction,
    delay,
    duration,
    finish,
    materialRef,
    onHalfway,
    segments = CONFIG.detailsReveal.BLOCK_SEGMENTS,
    renderOrder = 0,
}: CurlRevealBlockProps & { finish: (done: true) => void }) {
    const prefersReducedMotion = usePrefersReducedMotion();
    const returningToHero = useContext(SceneJourneyContext)?.returningToHero;
    const brisk = !!useDesktopRevealStudy();
    const lead = brisk ? Math.min(delay * STUDY_REVEAL.lead, STUDY_REVEAL.maxDelay) : delay;
    const write = brisk ? Math.min(duration, STUDY_REVEAL.cover) : duration;
    const erase = brisk ? Math.min(duration, STUDY_REVEAL.uncover) : duration;
    const meshRef = useRef<Mesh>(null);
    const playhead = useRef({ waiting: 0, elapsed: 0, revealed: false });
    const center = useMemo(() => new Vector3(), []);
    const radiusUv = useMemo(() => ({ value: new Vector2(1, 1) }), []);

    const { width, height, leftEdge, centerY } = useMemo(
        () => curlBlockRect(bounds),
        [bounds],
    );

    const radius = Math.min(cornerRadius, width / 2, height / 2);

    useLayoutEffect(() => {
        radiusUv.value.set(
            Math.max(radius / width, 1e-4),
            Math.max(radius / height, 1e-4),
        );
    }, [radiusUv, radius, width, height]);

    const shader = useMemo(() => roundedCurlShader(radiusUv), [radiusUv]);

    useFrame((_, delta) => {
        const mesh = meshRef.current;
        if (!mesh) return;
        if (returningToHero?.current) {
            mesh.visible = false;
            return;
        }
        const state = playhead.current;
        const settings = CONFIG.detailsReveal;
        const dt = Math.min(delta, settings.MAX_FRAME_DELTA);

        if (!prefersReducedMotion && state.elapsed === 0) {
            state.waiting += dt;
            if (state.waiting < lead) return;
            if (!mesh.parent?.visible) return;
            mesh.getWorldPosition(center);
            if (curlDropOpacity(center.y) < settings.MIN_VISIBLE_OPACITY || curlRiseOpacity(center.y) <= 0) return;
        }

        state.elapsed += dt;
        const phase = prefersReducedMotion ? 2 : wipePhase(state.elapsed, write, erase);
        if (!state.revealed && phase >= 1) {
            state.revealed = true;
            onHalfway();
        }
        if (phase >= 2) {
            mesh.visible = false;
            finish(true);
            return;
        }

        const fromLeft = (direction === "leftToRight") === (phase < 1);
        const scale = wipeScale(phase, brisk);
        mesh.scale.x = Math.max(scale, .0001);
        mesh.position.x = leftEdge + width * (fromLeft ? scale / 2 : 1 - scale / 2);
        mesh.visible = true;
    });

    return (
        <mesh
            ref={meshRef}
            position={[leftEdge, centerY, CONFIG.detailsReveal.BLOCK_Z]}
            scale-x={0.0001}
            visible={false}
            renderOrder={renderOrder}
        >
            <planeGeometry args={[width, height, 1, segments]} />
            <meshBasicMaterial
                ref={materialRef}
                color={color}
                transparent
                onBeforeCompile={shader}
            />
        </mesh>
    );
}
