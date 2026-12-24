import type { Object3D } from "three";

export interface PaperHand {
  model: Object3D;
  pose(progress: number, aspect: number): void;
  dispose(): void;
}

export interface PhoneHand {
  model: Object3D;
  hold(amount: number): void;
  dispose(): void;
}

export interface HandSet {
  paperUrl?: string;
  phoneUrl?: string;
  createPaper(source?: Object3D): PaperHand;
  createPhone(source?: Object3D): PhoneHand;
}
