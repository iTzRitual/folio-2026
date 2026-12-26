import { SKATE } from "@/config/skate";
import type { SkateInput } from "@/lib/skate/input";

export function pushCadence(input: SkateInput, frame: number = SKATE.ride.tick) {
  let elapsed = 0;
  return () => {
    input.set("up", elapsed % .18 < .08);
    elapsed += frame;
  };
}
