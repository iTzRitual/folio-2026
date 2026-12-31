import { DoubleSide, MathUtils, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, SRGBColorSpace, Texture } from "three";
import { CONFIG } from "@/config/constants";
import { contactShader, createFingerContact } from "./fingerContact";
import { edgeTilt, paperDrag, paperAngle, paperHeight, paperEdgeX, paperWidth } from "./letterPose";

const paper = CONFIG.workstation.PAPER;
const damping = paper.FLEX_DAMPING;
const stiffness = paper.FLEX_FREQUENCY ** 2;
const frequency = Math.sqrt(stiffness - damping ** 2);

export function createPaperFlex() {
  let grip = 0;
  let tip = 0;
  let speed = 0;
  const state = { bend: 0, curl: 0, flat: 0 };

  return (lift: number, dt: number, still: boolean) => {
    if (still || lift === 0) {
      tip = lift;
      speed = 0;
    } else if (dt > 0 && (grip !== lift || tip !== lift || speed)) {
      const t = MathUtils.clamp(dt, .0001, .1);
      const rate = (lift - grip) / t;
      const lag = 2 * damping * rate / stiffness;
      const offset = tip - grip + lag;
      const velocity = speed - rate;
      const decay = Math.exp(-damping * t);
      const sin = Math.sin(frequency * t) / frequency;
      const cos = Math.cos(frequency * t);
      tip = lift - lag + decay * (offset * cos + (velocity + damping * offset) * sin);
      speed = rate + decay * (velocity * cos - (damping * velocity + stiffness * offset) * sin);
      if (Math.abs(tip - lift) < .0003 && Math.abs(speed) < .005) {
        tip = lift;
        speed = 0;
      }
    }
    grip = lift;
    const travel = 4 * lift * (1 - lift);
    const free = still ? 0 : MathUtils.smoothstep(lift, 0, .28);
    const load = paper.SAG * travel + paper.INERTIA * (lift - tip);
    state.bend = -free * paper.MAX_BEND * Math.tanh(load / paper.MAX_BEND);
    state.curl = free * paper.TWIST * (travel - speed / paper.FLEX_FREQUENCY);
    const motion = Math.hypot(lift - tip, speed / paper.FLEX_FREQUENCY);
    state.flat = MathUtils.smoothstep(lift, .997, 1) * (1 - MathUtils.smoothstep(motion, .001, .006));
    return state;
  };
}

export function createPaperSurface(stock: Texture, ink: Texture) {
  const flex = createPaperFlex();
  const alternate = new Texture<HTMLImageElement>();
  alternate.colorSpace = SRGBColorSpace;
  const geometry = new PlaneGeometry(paperWidth, paperHeight, 40, 32);
  const separation = { value: 0 };
  const angle = { value: 0 };
  const centerX = { value: paper.REST_X as number };
  const shadow = new ShaderMaterial({
    uniforms: { separation, angle, centerX },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float separation, angle, centerX;
      varying vec2 offset;
      varying vec2 desk;
      void main() {
        offset = (uv - .5) * 1.35;
        vec3 p = position * 1.35;
        p.xy -= vec2(.003, .002) * (1. + 5. * separation);
        p.xy = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * p.xy;
        desk = p.xy + vec2(centerX, ${-paper.REST_Z});
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }
    `,
    fragmentShader: `
      uniform float separation;
      varying vec2 offset;
      varying vec2 desk;
      void main() {
        if (abs(desk.x) > ${CONFIG.workstation.CABINET_SIZE.x / 2} || abs(desk.y) > ${CONFIG.workstation.CABINET_SIZE.z / 2}) discard;
        float blur = .024 + .15 * separation;
        vec2 cover = 1. - smoothstep(vec2(.5 - blur), vec2(.5 + blur), abs(offset));
        gl_FragColor = vec4(0., 0., 0., cover.x * cover.y * .38 * (1. - separation));
      }
    `,
  });
  const fingers = createFingerContact();
  const uniforms = {
    ...fingers.uniforms,
    reading: { value: 0 },
    stock: { value: stock },
    ink: { value: ink },
    bend: { value: 0 },
    curl: { value: 0 },
    printAmount: { value: 1 },
    peel: { value: 0 },
    pressure: { value: 0 },
    shutter: { value: 0 },
  };
  const material = new MeshStandardMaterial({ side: DoubleSide, roughness: paper.ROUGHNESS });
  material.customProgramCacheKey = () => "contact-sheet";
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `
      uniform float bend, curl, peel;
      varying vec2 vSheet;
      vec2 arc(float distance, float curvature) {
        if (abs(curvature) < .001) return vec2(distance, 0.);
        float angle = distance * curvature;
        float halfSine = sin(angle * .5);
        return vec2(sin(angle), 2. * halfSine * halfSine) / curvature;
      }
    ` + shader.vertexShader
      .replace("#include <beginnormal_vertex>", `
        #include <beginnormal_vertex>
        vSheet = position.xy;
        vec2 axis = normalize(vec2(1., ${paper.BEND_SLOPE.toFixed(3)}));
        vec2 grip = vec2(${(paper.SUPPORT_WIDTH - paperWidth / 2).toFixed(3)}, ${paper.SUPPORT_Y.toFixed(3)});
        vec2 local = position.xy - grip;
        float reach = max(0., dot(local, axis));
        float curve = bend / ${(paperWidth - paper.SUPPORT_WIDTH).toFixed(3)};
        vec2 edge = arc(reach, curve);
        vec3 sheet = position;
        sheet.xy += axis * (edge.x - reach);
        sheet.z += edge.y;
        float fold = curl / ${paperHeight.toFixed(3)};
        vec2 corner = arc(local.y, fold);
        sheet.y += corner.x - local.y;
        sheet.z += corner.y;
        float radius = ${(paperWidth - paper.EDGE_SUPPORT).toFixed(3)};
        float lengthFree = max(0., position.x + ${(paperWidth / 2 - paper.EDGE_SUPPORT).toFixed(3)});
        vec2 lift = arc(lengthFree, peel / radius);
        sheet.xz += lift - vec2(lengthFree, 0.);
        float roll = reach * curve;
        float turn = lengthFree * peel / radius;
        float twist = local.y * fold;
        vec3 gradient = vec3(axis * (cos(roll) - 1.), sin(roll));
        vec3 dx = vec3(cos(turn), 0., sin(turn)) + axis.x * gradient;
        vec3 dy = vec3(0., cos(twist), sin(twist)) + axis.y * gradient;
        objectNormal = normalize(cross(dx, dy));
      `)
      .replace("#include <begin_vertex>", "vec3 transformed = sheet;");
    shader.fragmentShader = `
      ${contactShader}
      uniform sampler2D stock, ink;
      uniform float printAmount, pressure, reading, shutter;
      varying vec2 vSheet;
    ` + shader.fragmentShader
      .replace("#include <color_fragment>", `
        vec2 pageUv = vSheet / vec2(${paperWidth}, ${paperHeight}) + .5;
        vec3 base = texture2D(stock, pageUv).rgb;
        vec4 print = texture2D(ink, pageUv);
        vec2 gripDelta = vSheet - vec2(${paper.GRIP_INSET - paperWidth / 2}, ${paper.GRIP_Y});
        if (shutter > 0.) {
          vec2 offset = shutter * vec2(-gripDelta.y, gripDelta.x) / vec2(${paperWidth}, ${paperHeight});
          vec4 smear = vec4(print.rgb * print.a, print.a);
          for (int i = 1; i <= 3; i++) {
            vec2 tap = offset * (float(i) / 3.);
            vec4 a = texture2D(ink, pageUv - tap);
            vec4 b = texture2D(ink, pageUv + tap);
            smear += vec4(a.rgb * a.a + b.rgb * b.a, a.a + b.a);
          }
          print = vec4(smear.rgb / max(.0001, smear.a), smear.a / 7.);
        }
        float mask = clamp((length(gripDelta) - ${paper.GRIP_PRINT_RADIUS}) / ${paper.GRIP_PRINT_FEATHER}, 0., 1.);
        float overlay = (1. - printAmount) * mask;
        float coverage = print.a * (1. - overlay) / max(.001, 1. - print.a * overlay);
        vec3 sheetColor = mix(sqrt(base), sqrt(print.rgb), gl_FrontFacing ? coverage : print.a * .06);
        float pad = 1. - smoothstep(.002, .015, length(gripDelta));
        float palm = 1. - smoothstep(0., .046, length((gripDelta + vec2(.015, .01)) * vec2(1., .7)));
        float occlusion = max(pressure * (.36 * pad + .24 * palm), fingerShadow(vSheet) * ${paper.CONTACT_DENSITY});
        sheetColor *= sheetColor * (1. - occlusion);
        diffuseColor.rgb *= sheetColor;
      `)
      .replace("#include <tonemapping_fragment>", `
        #include <tonemapping_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, sheetColor, reading);
      `);
  };
  return {
    mesh: { geometry, material },
    projectHand: fingers.project,
    shadow: { geometry, material: shadow },
    flex(bend: number, curl: number, shutter = 0) {
      uniforms.shutter.value = shutter;
      uniforms.bend.value = bend;
      uniforms.curl.value = curl;
      uniforms.printAmount.value = 1;
    },
    setPrint(image: HTMLImageElement | null) {
      if (image && image !== alternate.image) {
        alternate.image = image;
        alternate.needsUpdate = true;
      }
      uniforms.ink.value = image ? alternate : ink;
    },
    update(lift: number, dt: number, still: boolean, aspect: number, progress: number) {
      uniforms.shutter.value = 0;
      const drag = paperDrag(progress);
      uniforms.peel.value = edgeTilt(progress, lift);
      uniforms.reading.value = MathUtils.smootherstep(lift, paper.READ_LIGHT, 1);
      uniforms.pressure.value = MathUtils.smootherstep(progress, paper.DRAG_END, paper.UNDER_EDGE);
      if (progress <= paper.REACH_START) uniforms.contact.value = 0;
      const { bend, curl, flat } = flex(lift, dt, still);
      angle.value = paperAngle(aspect, drag);
      centerX.value = MathUtils.lerp(paper.REST_X, paperEdgeX, drag);
      separation.value = MathUtils.smoothstep(lift, 0, paper.SHADOW_END);
      uniforms.bend.value = bend;
      uniforms.curl.value = curl;
      uniforms.printAmount.value = 1 - flat;
      return flat;
    },
    dispose() {
      alternate.dispose();
      shadow.dispose();
      material.dispose();
      geometry.dispose();
    },
  };
}
