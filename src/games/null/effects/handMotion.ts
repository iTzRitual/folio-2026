type Lift = { id: string; from: number; to: number; at: number; current: number };

export class HandMotion {
  private poses: (Lift | undefined)[] = [];

  height(index: number, id: string) {
    const pose = this.poses[index];
    return pose?.id === id ? pose.current : 0;
  }

  clear(index: number) {
    this.poses[index] = undefined;
  }

  sample(index: number, id: string, active: boolean, now: number, reduced: boolean) {
    const to = active ? 1 : 0;
    let pose = this.poses[index];
    if (!pose || pose.id !== id || pose.to !== to || reduced) {
      const current = reduced ? to : this.height(index, id);
      pose = { id, from: current, to, at: now, current };
      this.poses[index] = pose;
    }
    const t = Math.min(1, Math.max(0, now - pose.at) / (active ? 121 : 105));
    pose.current = pose.to + (pose.from - pose.to) * (1 - t) ** 3;
    return pose.current;
  }
}
