"use client";

import {
  createContext,
  useContext,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { useFrame } from "@react-three/fiber";
import { projectsData } from "@/data/content";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { advanceProjectFlight, createProjectFlight } from "@/lib/projectFlight";

type SelectionSource = "scroll" | "pointer" | "focus";

interface ProjectCursor {
  x: number;
  y: number;
  width: number;
  index: number;
  progress: number;
  manual: boolean;
  keyboard: boolean;
  flight: ReturnType<typeof createProjectFlight>;
}

interface ProjectHoverActions {
  reelRef: MutableRefObject<ProjectCursor>;
  selectProject: (source: SelectionSource, index: number) => void;
  resetHoveredPreview: () => void;
}

const ProjectHoverStateContext = createContext<string | null>(null);
const ProjectHoverActionsContext = createContext<ProjectHoverActions | null>(null);

export function ProjectHoverProvider({ children }: { children: ReactNode }) {
  const [preview, setPreview] = useState<string | null>(null);
  const reduced = usePrefersReducedMotion();
  const reelRef = useRef({
    x: 0, y: 0, width: 0, index: -1, progress: 0, manual: false, keyboard: false, flight: createProjectFlight(),
  });

  useFrame((_, dt) => {
    const { index, progress, manual, keyboard, flight } = reelRef.current;
    if (index >= 0 || flight.focus >= 0) advanceProjectFlight(flight, index, progress, manual, reduced || keyboard, dt);
  }, -1);

  const actions = useMemo<ProjectHoverActions>(() => {
    const selection = { scroll: -1, pointer: -1, focus: -1 };
    const selectProject = (source: SelectionSource, index: number) => {
      if (selection[source] === index) return;
      selection[source] = index;
      if (source === "scroll") {
        selection.pointer = -1;
        if (index < 0) selection.focus = -1;
      }
      const manual = selection.focus >= 0 ? selection.focus : selection.pointer;
      const next = selection.scroll < 0 || manual < 0 ? selection.scroll : manual;
      reelRef.current.manual = manual >= 0;
      reelRef.current.keyboard = selection.focus >= 0;
      if (next === reelRef.current.index) return;
      reelRef.current.index = next;
      setPreview(projectsData[next]?.preview ?? null);
    };
    return {
      reelRef,
      selectProject,
      resetHoveredPreview: () => selectProject("scroll", -1),
    };
  }, []);

  return (
    <ProjectHoverActionsContext.Provider value={actions}>
      <ProjectHoverStateContext.Provider value={preview}>
        {children}
      </ProjectHoverStateContext.Provider>
    </ProjectHoverActionsContext.Provider>
  );
}

export function useProjectHoverActions() {
  const context = useContext(ProjectHoverActionsContext);
  if (!context) throw new Error("Missing ProjectHoverProvider");
  return context;
}

export function useHoveredPreview() {
  return useContext(ProjectHoverStateContext);
}
