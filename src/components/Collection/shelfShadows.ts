import { MathUtils, Mesh, PlaneGeometry, ShaderMaterial, Uniform, Vector3, Vector4 } from "three";
import type { Cut } from "./choreography";
import { geometry } from "./catalogue";

const lip = geometry.shelf.surface;
const centerX = .2145, centerZ = .008;
const vector = new Vector3();

export function shelfShadows(cuts: readonly Cut[]) {
  const feet = cuts.map(() => new Vector4());
  const material = new ShaderMaterial({
    uniforms: { feet: new Uniform(feet), open: new Uniform(0) },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec2 grain;
      void main() {
        vec4 p = modelMatrix * vec4(position,1.);
        grain = vec2(position.x + ${centerX}, ${centerZ} - position.y);
        gl_Position = projectionMatrix * viewMatrix * p;
      }
    `,
    fragmentShader: `
      varying vec2 grain;
      uniform vec4 feet[${feet.length}];
      uniform float open;
      void main() {
        float shade = 0.;
        for (int i=0; i<${feet.length}; i++) {
          vec4 f = feet[i];
          vec2 offset = grain - f.xy;
          vec2 tangent = vec2(cos(f.z),sin(f.z));
          float d = distance(offset, tangent * clamp(dot(offset,tangent),-.158,.158));
          shade += f.w * (.8 * exp(-d * 235.) + .42 * exp(-d * 34.));
        }
        float edge = 1. - smoothstep(.239,.26,grain.y);
        gl_FragColor = vec4(.024,.012,.02,(1.-exp(-shade))*open*edge);
      }
    `,
  });
  const mesh = new Mesh(new PlaneGeometry(.401,.501), material);
  mesh.rotation.x = -Math.PI * .5;
  mesh.position.set(centerX,lip,centerZ);
  return {
    mesh,
    align(open: number, excluded = -1) {
      material.uniforms.open.value = MathUtils.smoothstep(open,.53,.9);
      for (const cut of cuts) {
        const { rotation, center, scale } = cut;
        const foot = feet[cut.index];
        if (cut.index === excluded) {
          foot.w = 0;
          continue;
        }
        const support = vector.set(0,-scale*.5,0).applyQuaternion(rotation).add(center);
        foot.set(support.x,support.z,0,1-MathUtils.smoothstep(support.y-lip,.001,.076));
        const axis = vector.set(1,0,0).applyQuaternion(rotation);
        foot.z = Math.atan2(axis.z,axis.x);
      }
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
