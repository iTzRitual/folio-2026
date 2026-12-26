import { MathUtils, Vector3, type Mesh } from "three";
import { CONFIG } from "@/config/constants";

const paper = CONFIG.workstation.PAPER;
const contacts = [
  [22624, 20833],
  [18929, 18686],
  [11302, 11334],
  [7257, 7434],
  [252, 228],
] as const;

export const contactShader = `
  uniform vec3 fingertips[${contacts.length}];
  uniform vec3 joints[${contacts.length}];
  uniform float contact;
  float fingerShadow(vec2 sheetPoint) {
    if (contact == 0.) return 0.;
    float shadow = 0.;
    for (int i = 0; i < ${contacts.length}; i++) {
      vec3 tip = fingertips[i];
      vec3 span = joints[i] - tip;
      float t = clamp(dot(sheetPoint - tip.xy, span.xy) / max(.000001, dot(span.xy, span.xy)), 0., 1.);
      vec3 nearest = tip + t * span;
      float height = max(0., nearest.z);
      float reach = .014 + .65 * height;
      vec2 delta = sheetPoint - nearest.xy - vec2(.003, -.12 * height);
      float cover = 1. - smoothstep(.003, reach, length(delta));
      shadow = max(shadow, cover * (1. - smoothstep(.0, .037, height)));
    }
    return shadow * contact;
  }
`;

export function createFingerContact() {
  const tips = contacts.map(() => new Vector3());
  const joints = contacts.map(() => new Vector3());
  const contact = { value: 0 };
  return {
    uniforms: { fingertips: { value: tips }, joints: { value: joints }, contact },
    project(hand: Mesh, progress: number) {
      const touch = MathUtils.smoothstep(progress, paper.REACH_START, paper.TOUCH);
      const release = MathUtils.smoothstep(progress, paper.DRAG_END, paper.UNDER_EDGE);
      contact.value = touch * (1 - release);
      if (!contact.value) return;
      hand.updateMatrix();
      for (let i = 0; i < contacts.length; i++) {
        hand.getVertexPosition(contacts[i][0], tips[i]).applyMatrix4(hand.matrix);
        hand.getVertexPosition(contacts[i][1], joints[i]).applyMatrix4(hand.matrix);
      }
    },
  };
}
