import { useFrame } from "@react-three/fiber";
import { useMemo, useState } from "react";
import { useProjectPreviewTextures } from "@/components/DetailsScene/ProjectPreviewOverlay";
import { listStudies, type ListStyle } from "@/config/studyLists";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useFontsReady } from "@/hooks/useFontsReady";
import { useListChoice } from "../Frames/choice";
import { ProjectRows, type ListProps } from "../Projection";
import { Entry } from "./Entry";
import { projectIndex } from "./layout";
import { Digit, Marker } from "./Marker";
import { createListMotion, moveIndex } from "./motion";

function Index({ width, first, pitch, style, type, body, ...props }: ListProps & { style: ListStyle }) {
  const { pxTo3DWidth: unit } = useHeroLayout();
  const posters = useProjectPreviewTextures();
  const ready = useFontsReady();
  const layout = useMemo(() => projectIndex(style, width, pitch, ready, type, body), [style, width, pitch, ready, type, body]);
  const [motion] = useState(createListMotion);
  const { gate, selection, reduced } = props;

  useFrame((_, dt) => {
    const { active, focused } = selection.current;
    moveIndex(motion, gate.current.visible ? active : -1, dt, reduced || focused);
  }, -1);

  const shared = { ...props, motion, layout };
  return (
    <group position={[0, -first * unit, 0]}>
      {(style === "reverse" || style === "point") && <Marker key={style} {...shared} />}
      {style === "counter" && layout.data.map(({ index, number }) => (
        <Digit {...shared} key={number} index={index} />
      ))}
      {layout.data.map(row => (
        <Entry {...shared} key={row.item.slug} row={row} poster={posters[row.item.preview]} />
      ))}
    </group>
  );
}

export function ProjectList(props: ListProps) {
  const style = listStudies[useListChoice()].id;
  if (style === "plain") return <ProjectRows {...props} />;
  return <Index {...props} style={style} />;
}
