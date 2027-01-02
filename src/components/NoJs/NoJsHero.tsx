import { heroContent, fallbackContent } from "@/data/content";

export function NoJsHero({ rendererFailed = false, onInteractive }: { rendererFailed?: boolean; onInteractive?: () => void }) {
    return (
        <div className="flex flex-col gap-16 min-h-screen items-center justify-center">
            <div className="flex flex-col gap-4">
                <h1 className="w-full max-w-full wrap-break-word text-(--text-primary) font-black text-[10vw] leading-[0.95] text-center mb-2">
                    {heroContent.title}
                </h1>
                <p className="flex flex-wrap justify-between gap-2 text-(--text-secondary) font-karla text-[clamp(0.875rem,1.5vw,2rem)]">
                    {heroContent.professions.map(role => <span key={role}>{role}</span>)}
                </p>
                <p className="mt-4 max-w-[36ch] text-balance font-karla text-[clamp(1rem,1.5vw,2rem)] leading-tight font-light">
                    {heroContent.subtitle}
                </p>
            </div>
            {onInteractive ? (
                <button type="button" className="font-karla underline underline-offset-4 py-3 px-4" onClick={onInteractive}>
                    {fallbackContent.interactive}
                </button>
            ) : <div className="flex border border-(--text-secondary) rounded-lg p-4 gap-4 w-fit self-center mx-[8.5%]">
                <div className="bg-(--text-secondary) rounded-full self-center inline-flex h-8 w-8 shrink-0 items-center justify-center text-(--bg) font-black">
                    !
                </div>
                <div className="text-left uppercase font-karla font-normal text-lg">
                    {rendererFailed ? fallbackContent.renderer : (
                        <>
                            {fallbackContent.noJavaScriptBefore}{" "}
                            <span className="bg-(--border) rounded-sm px-1">
                                {fallbackContent.noJavaScriptAction}
                            </span>{" "}
                            {fallbackContent.noJavaScriptAfter}
                        </>
                    )}
                </div>
            </div>}
        </div>
    );
}
