import { useThree } from "@react-three/fiber";
import { useContext, useEffect } from "react";
import { ScenePreparationContext } from "@/context/ScenePreparationContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { portraitDesk } from "@/lib/mobileComposition";
import type { RailFilm } from "./railFilm";

export function useRailMedia(film: RailFilm) {
  const preparation = useContext(ScenePreparationContext);
  const gl = useThree(state => state.gl);
  const mobile = useThree(({ size }) => portraitDesk(size.width, size.height));
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    if (!mobile || !preparation) return film.load();
    preparation.pending.add(film);
    const complete = () => { preparation.pending.delete(film); };
    const release = film.load(gl, complete, !reduced);
    return () => {
      complete();
      release();
    };
  }, [film, gl, preparation, mobile, reduced]);
}
