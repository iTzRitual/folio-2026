// src/app/page.tsx
"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { preload } from "react-dom";
import { fallbackContent } from "@/data/content";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import type { LenisOptions } from "lenis";
import { ReactLenis } from "lenis/react";
import { ProjectReader } from "@/components/ProjectPost";
import { folio2026 } from "@/components/ProjectPost/stories/folio2026";
import { Loader, type LoaderHandle } from "@/components/Loader";
import { SpaceOpening } from "@/components/FolioStudies/Space/Opening";
import { withHeroArrival } from "@/components/FolioStudies/Space/arrival";
import { useInputMode } from "@/hooks/useInputMode";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { NoJsContent } from "@/components/NoJs/NoJsContent";
import { deferStudio } from "@/lib/studioLoading";
import { CONFIG } from "@/config/constants";
import { useFontsReady } from "@/hooks/useFontsReady";
import { usePageScrollRuntime } from "@/hooks/usePageScrollRuntime";
import { pageScrollEasing } from "@/lib/pageScrollMotion";
import type { LoopVariant } from "@/lib/scrollLoop";
import { useTheme } from "@/context/ThemeContext";
import { useProjectPost } from "@/context/WorkPreviewContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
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

const StudioScene = dynamic(() => import("@/components/FolioStudies/Space/StudioScene"), {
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
    const path = usePathname();
    const surface = path.startsWith("/projects/") ? "/" : path.startsWith("/lab/case/") ? "/lab/case" : path;
    return <PortfolioPage path={surface} />;
}

const PortfolioPage = memo(function PortfolioPage({ path }: { path: string }) {
    const [reading, setReading] = useState(false);
    if (reading) return <NoJsContent onInteractive={() => setReading(false)} />;
    if (path === "/" || path === "/debug" || path === "/lab/work" || path.startsWith("/lab/work/") || path === "/lab/case") {
        const studio = <SpaceOpening withProjects><Portfolio pathname={path} Scene={StudioScene} onRead={() => setReading(true)} /></SpaceOpening>;
        if (path === "/") {
            return <ProjectReader variant="D" story={folio2026} base="/projects">{studio}</ProjectReader>;
        }
        return studio;
    }
    return <Portfolio pathname={path} />;
});

function ReadingOption({ onRead }: { onRead: () => void }) {
    const [available, setAvailable] = useState(false);
    useEffect(() => {
        if (location.pathname !== "/" || location.hash) return;
        const timer = window.setTimeout(() => setAvailable(true), CONFIG.loader.READING_OPTION_MS);
        return () => clearTimeout(timer);
    }, []);
    if (!available) return null;
    return (
        <button type="button" className="fixed z-50 left-1/2 -translate-x-1/2 bottom-[8dvh] px-4 py-3 bg-(--bg) text-(--text-primary) pointer-events-auto font-karla underline underline-offset-4" onClick={onRead}>
            {fallbackContent.read}
        </button>
    );
}

function Portfolio({ pathname, Scene = DynamicScene, onRead }: { pathname: string; Scene?: typeof DynamicScene; onRead?: () => void }) {
    if (pathname === "/" && typeof window !== "undefined") {
        preload(CONFIG.model.MODEL_URL, { as: "fetch", crossOrigin: "anonymous" });
        preload(CONFIG.workstation.ENVIRONMENT_URL, { as: "fetch", crossOrigin: "anonymous" });
    }
    const [portfolioOnly] = useState(deferStudio);
    const loaderRef = useRef<LoaderHandle>(null);
    const advanceWorkstation = useCallback((value: number) => loaderRef.current?.advanceWorkstation(value), []);
    const advanceAssets = useCallback((value: number) => loaderRef.current?.advanceAssets(value), []);
    const [removeLoader, setRemoveLoader] = useState(false);
    const [presenting, setPresenting] = useState(false);
    const present = useCallback(() => setPresenting(true), []);
    const inputMode = useInputMode();
    const prefersReducedMotion = usePrefersReducedMotion();
    const isDebug = pathname === "/debug";
    const preview = process.env.NODE_ENV === "development" && pathname === "/lab/loops";
    const [previewVariant, setPreviewVariant] = useState<LoopVariant>(CONFIG.scrollLoop.DEFAULT);
    const variant = preview ? previewVariant : CONFIG.scrollLoop.DEFAULT;
    const study = useFolioStudy();
    const Opening = study?.Loading ?? Loader;
    const withContact = !!study || preview || isDebug || pathname === "/" || pathname === "/lab/messages" || pathname === "/lab/hands";
    const loopEnabled = withContact && (!prefersReducedMotion || preview);
    const fontsReady = useFontsReady();
    const themeContext = useTheme();
    const { status, fail, ready } = useSceneRecovery();
    const rendererFailed = status === "failed";
    const post = useProjectPost();
    useLayoutEffect(() => {
        if (removeLoader || rendererFailed) post?.loaded();
    }, [post, removeLoader, rendererFailed]);

    const [debugSettings, setDebugSettings] =
        useState<DebugSettings>(() => {
            if (typeof window === "undefined") return DEBUG_DEFAULTS;
            const sky = new URLSearchParams(window.location.search).get("sky");
            if (sky !== "moon" && sky !== "sunset") return DEBUG_DEFAULTS;
            return { ...DEBUG_DEFAULTS, lighting: { ...DEBUG_DEFAULTS.lighting, sky } };
        });
    const bioVariant = debugSettings.bio.variant;
    const stop = useMemo(() => {
        const desk = createDeskStop();
        return Scene === StudioScene ? withHeroArrival(desk) : desk;
    }, [Scene]);
    const { lenisRef, overflowViewports, openSection, preparePage, finishOpening } = usePageScrollRuntime({
        enabled: !rendererFailed,
        loopEnabled,
        onLoopFrame: stop.afterScroll,
        bioVariant,
        fontsReady,
        removeLoader,
        prefersReducedMotion,
    });

    const options = useMemo<LenisOptions>(() => ({
        ...LENIS_OPTIONS,
        infinite: loopEnabled,
        syncTouch: loopEnabled,
        virtualScroll: data => {
            if (data.event.defaultPrevented) return false;
            return stop.virtualScroll(data, lenisRef.current?.lenis);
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
                        <main className="relative w-full min-h-screen overflow-x-clip bg-(--bg)">
                            <div className="fixed inset-0 z-0 pointer-events-none">
                                {!removeLoader && (
                                    <Opening
                                        ref={loaderRef}
                                        portfolioOnly={portfolioOnly}
                                        ready={status === "ready" && fontsReady}
                                        preparePage={preparePage}
                                        onPresent={present}
                                        onComplete={() => finishOpening(() => setRemoveLoader(true))}
                                    />
                                )}
                                {!removeLoader && !presenting && onRead && <ReadingOption onRead={onRead} />}
                                <div className="w-full h-full pointer-events-auto" inert={!removeLoader}>
                                    <SceneBoundary onFailure={fail}>
                                        <Scene
                                            interactive={removeLoader}
                                            portfolioOnly={portfolioOnly}
                                            startAnimation={presenting || removeLoader}
                                            onWorkstationProgress={advanceWorkstation}
                                            onAssetProgress={advanceAssets}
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

                            <div
                                aria-hidden="true"
                                className="relative z-10 w-full pointer-events-none"
                                style={{
                                    height: `${(
                                        TIMELINE_VIEWPORTS +
                                        overflowViewports +
                                        CONFIG.workstation.REVEAL_VIEWPORTS
                                    ) * 100}dvh`,
                                }}
                            />
                        </main>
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
            <RecordContact pathname={pathname} openSection={openSection} loopEnabled={loopEnabled} stop={stop} lenisRef={lenisRef} ready={removeLoader} showCamera={isDebug && removeLoader}>
                {page}
            </RecordContact>
        </>
    );
}
