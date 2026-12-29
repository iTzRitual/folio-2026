import {
  Color, FramebufferTexture, LinearFilter, Mesh, PlaneGeometry, ShaderMaterial,
  Uniform, Vector2, WebGLRenderTarget, type PerspectiveCamera, type WebGLRenderer,
} from "three";
import { collectionTarget, copy } from "./materials";
import type { Journey } from "./journey";

const vertexShader = `
  varying vec2 vUV;
  void main() {
    vUV = uv;
    gl_Position = vec4(position.xy, 1., 1.);
  }
`;

const lens = `
  uniform sampler2D frame;
  uniform vec2 radius;
  varying vec2 vUV;
  void main() {
    vec3 highlights = vec3(0.);
    float weights = 0.;
    vec2 ray = vec2(0.,1.);
    mat2 stepAngle = mat2(-.73737,-.67549,.67549,-.73737);
    for (int i=0; i<28; i++) {
      ray = stepAngle * ray;
      vec2 uv = vUV + ray * radius * sqrt(float(i) / 28.);
      vec3 rgb = texture2D(frame,uv).rgb;
      float w = 1. + 6. * pow(max(rgb.r,max(rgb.g,rgb.b)), 2.);
      highlights += w * rgb;
      weights += w;
    }
    gl_FragColor = vec4(highlights / weights, 1.);
  }
`;

const film = `
  varying vec2 vUV;
  uniform sampler2D src;
  uniform sampler2D soft;
  uniform float span;
  uniform float power;
  uniform float lift;
  uniform float shelf;
  uniform vec3 tint;
  uniform vec2 aim;
  uniform vec2 shadeAt;
  uniform vec2 cubby;
  float noise(vec2 p) {
    return fract(52.982 * fract(dot(p,vec2(.06711056,.00583715)))) - .5;
  }
  void main() {
    vec2 uv = vUV;
    vec2 screen = vec2(span,1.);
    vec2 offset = uv - .5;
    float falloff = smoothstep(.16,.76,length(offset));
    vec2 roll = (1. - shelf) * (aim * vec2(.003,.004) - offset * .014) * power;
    vec3 base = texture2D(src,uv + roll).rgb;
    vec3 rear = texture2D(soft,uv + roll).rgb;
    float field = mix(1.,.08 + falloff * .68,shelf);
    vec3 image = mix(base, rear, power * mix(field,1.,lift));
    vec2 bulb = (uv - cubby) * screen;
    float light = exp(-dot(bulb,bulb) * 5.);
    float glow = exp(-dot(bulb,bulb) * 1.4);
    vec2 pos = (uv - shadeAt) * screen;
    float back = exp(-dot(pos,pos)*6.);
    float guide = length(vec2((uv.x-.5)*.8,uv.y-.52));
    float low = smoothstep(.26,.64,guide);
    float cover = 1. - smoothstep(.0,.32,uv.y);
    float ambient = mix(.91,1.08,shelf) - .32 * lift;
    image *= 1. + power * (ambient - 1. - .32*low - .21*cover);
    float split = abs(bulb.x + .042*bulb.y - .008*aim.x);
    float beam = exp(-split*53.) * (1.-smoothstep(.105,.38,abs(bulb.y)));
    vec3 bounced = tint * (.024*glow+.048*light) + vec3(.066,.041,.018)*light;
    image += power * (1.-lift) * (bounced + vec3(.172,.198,.238)*beam*shelf);
    image *= 1. - power * (.26+.33*shelf)*back;
    image += power * noise(gl_FragCoord.xy) * .023;
    gl_FragColor = vec4(image,1.);
  }
`;

export function viewfinder(gl: WebGLRenderer, state: Journey) {
  const size = new Vector2();
  gl.getDrawingBufferSize(size);
  let frame = new FramebufferTexture(size.x, size.y);
  frame.magFilter = frame.minFilter = LinearFilter;
  const shelf = state.edition === "d";
  const quad = new PlaneGeometry(2, 2);
  const lensRadius = new Vector2();
  const blur = new WebGLRenderTarget(1,1,{depthBuffer:false});
  const image = collectionTarget();
  const trunks = new WebGLRenderTarget(1,1);
  const filter = new Mesh(quad, new ShaderMaterial({
    uniforms: { frame: new Uniform(frame), radius: new Uniform(lensRadius) },
    vertexShader, fragmentShader: lens, depthWrite:false, depthTest:false, toneMapped:false,
  }));
  const field = new Vector2();
  const focus = new Mesh(quad, new ShaderMaterial({
    uniforms: { frame: new Uniform(trunks.texture), radius: new Uniform(field) },
    vertexShader, fragmentShader: lens, depthWrite:false, depthTest:false, toneMapped:false,
  }));
  focus.frustumCulled = false;
  focus.renderOrder = -10;
  const present = new Mesh(quad, copy(image.texture));
  const controls = {
    src: new Uniform(frame), soft: new Uniform(blur.texture), shelf: new Uniform(+shelf),
    aim: new Uniform(state.pointer), span: new Uniform(1), power: new Uniform(0), lift: new Uniform(0),
    shadeAt: new Uniform(new Vector2(.3,.5)), cubby: new Uniform(new Vector2(.63,.48)), tint: new Uniform(new Color()),
  };
  const backdrop = new Mesh(quad, new ShaderMaterial({
    uniforms: controls, vertexShader, fragmentShader: film, depthWrite:false, depthTest:false, toneMapped:false,
  }));
  backdrop.renderOrder = -10;
  backdrop.frustumCulled = filter.frustumCulled = present.frustumCulled = false;
  function resized() {
    gl.getDrawingBufferSize(size);
    return frame.image.width !== size.x || frame.image.height !== size.y;
  }
  function snap(camera: PerspectiveCamera) {
    if (resized()) {
      frame.dispose();
      frame = new FramebufferTexture(size.x, size.y);
      frame.minFilter = frame.magFilter = LinearFilter;
      controls.src.value = filter.material.uniforms.frame.value = frame;
    }
    const ratio = Math.min(1, Math.sqrt(2560000 / Math.max(1,size.x*size.y)));
    image.setSize(Math.max(1, Math.round(size.x*ratio)), Math.max(1, Math.round(size.y*ratio)));
    blur.setSize(Math.max(1, Math.round(size.x*ratio*.38)), Math.max(1, Math.round(size.y*ratio*.38)));
    controls.span.value = camera.aspect;
    const defocus = shelf ? .0078 : .013;
    lensRadius.set(defocus/camera.aspect, defocus);
    gl.setRenderTarget(null);
    gl.copyFramebufferToTexture(frame);
    gl.setRenderTarget(blur);
    gl.render(filter, camera);
  }

  function focusShelf(distance: number) {
    const step = .66;
    const strength = .022 * distance;
    trunks.setSize(Math.round(image.width*step),Math.round(image.height*step));
    field.set(strength / controls.span.value, strength);
    gl.setRenderTarget(trunks);
  }

  return {
    controls, backdrop, present, snap, resized, image, focus, focusShelf,
    dispose() {
      for (const resource of [quad, frame, blur, image, trunks, focus.material, backdrop.material, present.material, filter.material]) resource.dispose();
    },
  };
}
