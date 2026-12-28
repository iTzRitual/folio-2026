import { useDeferredValue, useEffect, useState } from "react";
import { indexTypes, scaleStudies } from "@/config/studyIndexType";
import { useScaleChoice, useTypeChoice } from "./choice";

let fonts: Promise<Set<string>> | undefined;

function prepareFonts() {
  fonts ??= Promise.all(indexTypes.map(async ({ setting }) => {
    if (!setting?.family) return "";
    const { family, font, weight } = setting;
    const face = new FontFace(family, "url(" + font + ")", { weight: String(weight) });
    try {
      document.fonts.add(await face.load());
      return family;
    } catch {
      return "";
    }
  })).then(loaded => new Set(loaded));
  return fonts;
}

export function useIndexType() {
  const index = useTypeChoice();
  const scale = useScaleChoice();
  const active = index >= 0 || scale >= 0;
  const [loaded, setLoaded] = useState<Set<string>>();
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    prepareFonts().then(result => { if (!cancelled) setLoaded(result); });
    return () => { cancelled = true; };
  }, [active]);
  const setting = (scale < 0 ? indexTypes[index] : scaleStudies[scale])?.setting;
  return useDeferredValue(setting?.family && !loaded?.has(setting.family) ? undefined : setting);
}
