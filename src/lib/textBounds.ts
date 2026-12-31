import type { Mesh } from "three";

export interface TextBounds {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

interface TroikaText {
    textRenderInfo?: {
        blockBounds: [number, number, number, number];
        glyphBounds?: Float32Array;
    };
}

export function readTextBounds(mesh: Mesh, mode: "block" | "caption" = "block"): TextBounds | null {
    const info = (mesh as Mesh & TroikaText).textRenderInfo;
    if (!info) return null;

    const [minX, minY, maxX, maxY] = info.blockBounds;
    if (maxX - minX <= 0 || maxY - minY <= 0) return null;

    const bounds = { minX, minY, maxX, maxY };
    const glyphs = info.glyphBounds;
    if (mode === "caption" && glyphs) {
        for (let i = 0; i < glyphs.length; i += 4) {
            bounds.minY = Math.min(bounds.minY, glyphs[i + 1]);
            bounds.maxY = Math.max(bounds.maxY, glyphs[i + 3]);
        }
    }
    return bounds;
}

export function sameTextBounds(a: TextBounds | null, b: TextBounds) {
    return (
        a !== null &&
        a.minX === b.minX &&
        a.minY === b.minY &&
        a.maxX === b.maxX &&
        a.maxY === b.maxY
    );
}
