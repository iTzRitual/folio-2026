// src/app/page.tsx
"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import type { LenisOptions } from "lenis";
import { ReactLenis } from "lenis/react";
import { Loader, type LoaderHandle } from "@/components/Loader";
import { useInputMode } from "@/hooks/useInputMode";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { NoJsContent } from "@/components/NoJs/NoJsContent";
import { CONFIG } from "@/config/constants";
import { useFontsReady } from "@/hooks/useFontsReady";
import { usePageScrollRuntime } from "@/hooks/usePageScrollRuntime";
import { pageScrollEasing } from "@/lib/pageScrollMotion";
import { wrapScroll, type LoopVariant } from "@/lib/scrollLoop";
import { useTheme } from "@/context/ThemeContext";
import { useSceneRecovery } from "@/hooks/useSceneRecovery";
import { createDeskStop } from "@/components/RecordContact/deskStop";
import { RecordContact } from "@/components/RecordContact/Contact";
import { SceneBoundary } from "@/components/SceneBoundary";
import {
    DEBUG_DEFAULTS,
    type DebugSettings,
} from "@/config/debugSettings";

const DynamicScene = dynamic(() => import("@/components/Scene"), {
    ssr: false,
});

// Code-split so leva never reaches the production bundle; only /debug pays for
// it.
const DynamicDebugPanel = dynamic(() => import("@/components/DebugPanel"), {
    ssr: false,
});

const LoopPreview = dynamic(() => import("@/components/LoopPreview"), {
    ssr: false,
});

const TIMELINE_VIEWPORTS = CONFIG.scrollTimeline.VIEWPORTS;

const LENIS_OPTIONS = {
    autoRaf: false,
    lerp: 0,
    duration: CONFIG.scrollTimeline.LENIS_DURATION,
    easing: pageScrollEasing,
} as const;

export default function Home() {
    const loaderRef = useRef<LoaderHandle>(null);
    const advanceWorkstation = useCallback((value: number) => loaderRef.current?.advanceWorkstation(value), []);
    const [canvasReady, setCanvasReady] = useState(false);
    const canvasCreated = useCallback(() => setCanvasReady(true), []);
    const [startScene, setStartScene] = useState(false);
    const [removeLoader, setRemoveLoader] = useState(false);
    const inputMode = useInputMode();
    const prefersReducedMotion = usePrefersReducedMotion();
    const pathname = usePathname();
    const isDebug = pathname === "/debug";
    const preview = process.env.NODE_ENV === "development" && pathname === "/lab/loops";
    const [previewVariant, setPreviewVariant] = useState<LoopVariant>(CONFIG.scrollLoop.DEFAULT);
    const variant = preview ? previewVariant : CONFIG.scrollLoop.DEFAULT;
    const withContact = preview || isDebug || pathname === "/" || pathname === "/lab/messages" || pathname === "/lab/hands" || pathname.startsWith("/projects/");
    const loopEnabled = withContact && (!prefersReducedMotion || preview);
    const fontsReady = useFontsReady();
    const themeContext = useTheme();
    const { status, fail, ready } = useSceneRecovery();
    const rendererFailed = status === "failed";

    const [debugSettings, setDebugSettings] =
        useState<DebugSettings>(() => {
            if (typeof window === "undefined") return DEBUG_DEFAULTS;
            const sky = new URLSearchParams(window.location.search).get("sky");
            if (sky !== "moon" && sky !== "sunset") return DEBUG_DEFAULTS;
            return { ...DEBUG_DEFAULTS, lighting: { ...DEBUG_DEFAULTS.lighting, sky } };
        });
    const bioVariant = debugSettings.bio.variant;
    const { lenisRef, overflowViewports } = usePageScrollRuntime({
        enabled: !rendererFailed,
        loopEnabled,
        bioVariant,
        fontsReady,
        removeLoader,
        prefersReducedMotion,
    });

    const stop = useMemo(() => createDeskStop(), []);
    const options = useMemo<LenisOptions>(() => ({
        ...LENIS_OPTIONS,
        infinite: loopEnabled,
        syncTouch: loopEnabled,
        virtualScroll: data => {
            const lenis = lenisRef.current?.lenis;
            if (data.event.defaultPrevented) return false;
            const y = lenis?.targetScroll ?? window.scrollY;
            return stop.virtualScroll(data, loopEnabled ? wrapScroll(y, lenis?.limit) : y);
        },
    }), [lenisRef, stop, loopEnabled]);
    const page = (
        <>
            <NoJsContent rendererFailed={rendererFailed} />
            <div className="js-only-app" data-renderer-status={status}>
                {!rendererFailed && (
                    <>
                        {removeLoader && !prefersReducedMotion && (loopEnabled || inputMode === "fine") && (
                            <ReactLenis root ref={lenisRef} options={options} />
                        )}
                        <div className="relative w-full min-h-screen overflow-x-hidden bg-(--bg)">
                            <div className="fixed inset-0 z-0 pointer-events-none">
                                {!removeLoader && (
                                    <Loader
                                        canvasReady={canvasReady}
                                        ref={loaderRef}
                                        ready={status === "ready" && fontsReady}
                                        onExitStart={() => setStartScene(true)}
                                        onComplete={() => setRemoveLoader(true)}
                                    />
                                )}
                                <div className="w-full h-full pointer-events-auto">
                                    <SceneBoundary onFailure={fail}>
                                        <DynamicScene
                                            startAnimation={startScene}
                                            onWorkstationProgress={advanceWorkstation}
                                            onCanvasReady={canvasCreated}
                                            inputMode={inputMode}
                                            detailsOverflowViewports={overflowViewports}
                                            loopVariant={loopEnabled ? variant : undefined}
                                            isDebug={isDebug}
                                            bioVariant={bioVariant}
                                            themeContext={themeContext}
                                            debugSettings={debugSettings}
                                            onFailure={fail}
                                            onReady={ready}
                                        />
                                    </SceneBoundary>
                                </div>
                            </div>

                            <main
                                className="relative z-10 w-full pointer-events-none"
                                style={{
                                    height: `${(
                                        TIMELINE_VIEWPORTS +
                                        overflowViewports +
                                        CONFIG.workstation.REVEAL_VIEWPORTS
                                    ) * 100}dvh`,
                                }}
                            />
                        </div>
                    </>
                )}
            </div>
        </>
    );
    if (rendererFailed || !withContact) return page;
    return (
        <>
            {isDebug && <DynamicDebugPanel onChange={setDebugSettings} />}
            {preview && removeLoader && (
                <LoopPreview
                    variant={previewVariant}
                    onChange={setPreviewVariant}
                    reducedMotion={prefersReducedMotion}
                    overflowViewports={overflowViewports}
                />
            )}
            <RecordContact loopEnabled={loopEnabled} stop={stop} lenisRef={lenisRef} ready={removeLoader} showCamera={isDebug && removeLoader}>
                {page}
            </RecordContact>
        </>
    );
}
