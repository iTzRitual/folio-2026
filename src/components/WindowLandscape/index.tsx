"use client";

import { useEffect, useMemo } from "react";
import { Landscape } from "./landforms";
import { sunset } from "./sky";
import { mountains } from "./peaks";
import { forest } from "./forest";
import { lakeside } from "./lakeside";

function createLandscape() {
  const scene = new Landscape();
  lakeside(scene);
  forest(scene);
  mountains(scene);
  sunset(scene);
  return scene.geometry();
}

const noRaycast = () => null;

export function WindowLandscape() {
  const geometry = useMemo(() => createLandscape(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh name="WindowLandscape" geometry={geometry} raycast={noRaycast}
    position={[0, -.46, 0]} rotation={[.18, 0, 0]} scale={.01} renderOrder={1}>
    <meshBasicMaterial vertexColors toneMapped={false} fog={false} />
  </mesh>;
}
