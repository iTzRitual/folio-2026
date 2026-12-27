import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { BufferGeometry, Mesh, MeshBasicMaterial } from "three";
import type { SkateGame } from "@/lib/skate/game";
import type { CameraFeed } from "../CRTDisplay";
import { projectMarker, sprayPaint } from "./markerDecal";

export function Marker({ game, feed }: { game: SkateGame; feed: CameraFeed }) {
  const previous = useRef<SkateGame["checkpoint"]>(null);
  const receiver = useRef<ReturnType<typeof projectMarker>["surface"]>(undefined);
  const paint = useMemo(() => {
    const ink = new MeshBasicMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
      polygonOffsetUnits: -3, alphaTest: .012, toneMapped: false, fog: false,
    });
    const mesh = new Mesh(new BufferGeometry(), ink);
    mesh.name = "SkateMarker";
    mesh.visible = false;
    mesh.renderOrder = 2;
    mesh.raycast = () => null;
    return mesh;
  }, []);

  useLayoutEffect(() => () => {
    paint.geometry.dispose();
    paint.material.map?.dispose();
    paint.material.dispose();
  }, [paint]);

  useFrame(() => {
    const marker = game.checkpoint;
    if (marker !== previous.current) {
      previous.current = marker;
      feed.dirty = true;
      if (!marker) {
        paint.visible = false;
        receiver.current = undefined;
        return;
      }
      const { geometry, surface } = projectMarker(paint, game.park, marker);
      receiver.current = surface;
      paint.material.map ??= sprayPaint();
      paint.geometry.dispose();
      paint.geometry = geometry;
      paint.visible = !!surface;
    }
    if (receiver.current) {
      paint.visible = receiver.current.visible;
      paint.material.opacity = receiver.current.material.opacity;
    }
  }, .64);

  return <primitive object={paint} />;
}
