import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { MathUtils } from "three";
import { SKATE } from "@/config/skate";
import { SKATE_PARK } from "@/config/skatePark";
import type { SkateSession } from "@/lib/skate/session";
import type { CameraFeed } from "../CRTDisplay";
import { useStudioSubject } from "../Workstation/StudioRoom";
import { createBoundaryModel } from "./BoundaryGeometry";

const { drop, landings } = SKATE_PARK;

function advance(model: ReturnType<typeof createBoundaryModel>, run: SkateSession, feed: CameraFeed, dt: number) {
  const { group, motion } = model;
  const elapsed = run.time.current - landings.at(-1)!;
  const t = MathUtils.clamp(1 + elapsed / drop.duration, 0, 1);
  const bounce = MathUtils.clamp(elapsed / drop.rebound, 0, 1);
  group.visible = t > 0;
  group.position.y = drop.height * (1 - t * t) + drop.bounce * 4 * bounce * (1 - bounce);
  group.rotation.z = -drop.tilt * (1 - t);
  if (!run.started || run.leaving || run.paused) return;
  const { board } = run.game;
  if (!motion.update(board, Math.min(dt, SKATE.ride.maxFrame), run.resets)) return;
  model.sync();
  if (!board.speed && board.mode === "ride") feed.dirty = true;
}

export function ParkBoundary({ run, feed }: { run: SkateSession; feed: CameraFeed }) {
  const { board, park } = run.game;
  const model = useMemo(() => createBoundaryModel(park, board), [park, board]);
  useStudioSubject(model.group, "manual");
  useEffect(() => model.dispose, [model]);
  useFrame((_, dt) => advance(model, run, feed, dt), .61);
  return <primitive object={model.group} />;
}
