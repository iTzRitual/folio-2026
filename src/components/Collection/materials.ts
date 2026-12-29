import {
  Color, DoubleSide, ShaderMaterial, Uniform, Vector2, WebGLRenderTarget,
  type Texture,
} from "three";
import { CONFIG } from "@/config/constants";

export function collectionTarget() {
  return new WebGLRenderTarget(1, 1, {
    samples: CONFIG.antialiasing.WORKSTATION_MSAA_SAMPLES,
    resolveDepthBuffer: false,
  });
}

const surface = `
  varying vec2 vUV;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vLocal;
  void main() {
    vec4 p = modelViewMatrix * vec4(position,1.);
    vView = -p.xyz;
    vNormal = normalMatrix * normal;
    vUV = uv;
    vLocal = position;
    gl_Position = projectionMatrix * p;
  }
`;

const stock = `
  uniform sampler2D ink;
  uniform vec3 tint;
  uniform float focus;
  uniform float loaded;
  uniform vec2 point;
  varying vec2 vUV;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vLocal;
  float grain(vec2 p) {
    vec3 n = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973));
    n += dot(n,n.yzx+33.33);
    return fract((n.x+n.y)*n.z);
  }
  float shine(float n, float k) { return exp(-k * n*n); }
`;

export function cover(texture: Texture, color: Color, pointer: Vector2) {
  const panel = new ShaderMaterial({
    vertexShader: surface,
    uniforms: {
      ink: new Uniform(texture), tint: new Uniform(color),
      focus: new Uniform(0), loaded: new Uniform(0), point: new Uniform(pointer),
    },
    fragmentShader: stock + `
      void main() {
        vec3 n = normalize(vNormal);
        vec3 eye = normalize(vView);
        vec2 st = vUV;
        vec3 art = texture2D(ink, st).rgb;
        float grazing = 1. - max(0., dot(n,eye));
        float grit = grain(floor(st * 1260.));
        vec3 paper = mix(.62 * tint, art, loaded);
        vec3 sun = normalize(vec3(-.44, .75, .87));
        vec3 bounce = normalize(vec3(.8, -.3, .7));
        float light = clamp(.37 + .46 * max(0.,dot(n,sun)) + .29 * max(0.,dot(n,bounce)), .44, 1.);
        light = mix(light*.864,1.,focus*.83);
        vec3 pigment = max(vec3(0.),paper*(.967 + .054*grit));
        if (abs(vLocal.z) < .00749) {
          pigment *= .80;
        }
        float shade = min(min(st.x,1.-st.x),min(st.y,1.-st.y));
        float edge = 1. - smoothstep(.0008,.0031+fwidth(st.y),shade);
        float seam = shine(st.x-.013,62000.);
        float curve = .12*smoothstep(.18,.98,st.y) + .13*sin(3.14*st.x);
        vec3 r = reflect(-eye,n);
        float glare = r.x*.92-r.y*.56 + .34*st.x - .22*st.y + curve;
        glare += (grit-.5)*.021 - point.x*.20 + point.y*.088;
        float varnish = .057*shine(glare-.41,36.) + .037*shine(glare-.4,410.) + .1*shine(glare+.54,56.)*grazing;
        vec3 iridescence = .5+.5*cos(glare*25.+vec3(.2,2.,4.7));
        vec3 mirror = (.58 + .42*iridescence) * varnish;
        vec3 c = pigment*light + vec3(.54,.65,.82)*(.015+.14*grazing*grazing) + mirror;
        c += .045*edge + seam*(grit-.59)*.10;
        gl_FragColor = vec4(c,1.);
      }
    `,
    toneMapped: false,
  });
  return panel;
}

export function wax(texture: Texture, color: Color, pointer: Vector2) {
  return new ShaderMaterial({
    vertexShader: surface,
    uniforms: { ink: new Uniform(texture), tint: new Uniform(color), point: new Uniform(pointer) },
    fragmentShader: stock + `
      void main() {
        vec2 p = vUV*2.-1.;
        float radius = length(p);
        if (radius < .021) discard;
        vec3 eye = normalize(vView);
        vec3 r = reflect(-eye, normalize(vNormal));
        float angle = atan(p.y,p.x) - dot(r.xy,vec2(.26,.65)) + dot(point,vec2(.16,.33));
        float frequency = 770.;
        float groove = cos(frequency*radius) * (1.-smoothstep(.85,3.8,frequency*fwidth(radius)));
        float track = step(.016,abs(fract(radius*6.9)-.5));
        float press = smoothstep(.435,.448,radius) * (1.-smoothstep(.952,.96,radius)) * track;
        float foil = cos(2.*angle+.7);
        float flare = .26*pow(max(0.,foil),12.) + .22*pow(max(0.,foil),2.);
        vec3 rainbow = .5+.5*cos(24.*angle - 7.*radius + vec3(0.,2.15,4.2));
        vec3 base = vec3(.044,.045,.055) + .045*press + vec3(.085)*smoothstep(.983,1.,radius);
        vec3 shineColor = mix(vec3(.55,.66,.82),tint,.21) + .16*rainbow*press;
        vec3 c = base + shineColor*(flare*(.68+.26*press)+.012*groove*press);
        c += .13*shine(radius-.979,80000.) + .12*shine(radius-.436,36000.);
        vec2 uvLabel = p/.672 + .5;
        vec3 lab = texture2D(ink,uvLabel).rgb;
        c = mix(c,lab,1.-smoothstep(.333,.338,radius));
        gl_FragColor = vec4(c,1.);
      }
    `,
    toneMapped: false, side: DoubleSide,
  });
}

export function shadow() {
  return new ShaderMaterial({
    vertexShader: surface,
    transparent: true,
    depthWrite: false,
    uniforms: { strength: new Uniform(.7) },
    fragmentShader: `
      varying vec2 vUV;
      uniform float strength;
      void main() {
        vec2 st = abs(vUV - .5);
        float d = length(max(vec2(0.),st-.312));
        float a = exp(-156.*d*d) * (1.-smoothstep(.124,.18,d));
        gl_FragColor = vec4(.008,.010,.018,a*strength);
      }
    `,
  });
}

const flat = `
  varying vec2 vUV;
  void main() {
    vUV=uv;
    gl_Position=vec4(position.xy,1.,1.);
  }
`;

export function copy(texture: Texture, blur = false) {
  return new ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { src: new Uniform(texture) },
    vertexShader: flat,
    fragmentShader: `
      uniform sampler2D src;
      varying vec2 vUV;
      void main() {
        ${blur ? `
        vec3 col = vec3(0.);
        float total = 0.;
        for (int i=0; i<128; ++i) {
          float t = float(i) + .5;
          float phi = 2.39996323 * t;
          float w = exp(-t*.027);
          vec2 offset = vec2(cos(phi)*.81,sin(phi))*sqrt(t)*.018;
          col += texture2D(src,vUV+offset).rgb*w;
          total += w;
        }
        gl_FragColor = vec4(col/total,1.);` : "gl_FragColor = texture2D(src,vUV);"}
      }
    `,
  });
}

export function room(photo: Texture, fog: Texture, pointer: Vector2) {
  return new ShaderMaterial({
    depthWrite: false, depthTest: false, toneMapped: false,
    uniforms: {
      src: new Uniform(photo), haze: new Uniform(fog), point: new Uniform(pointer),
      tint: new Uniform(new Color()), amount: new Uniform(0), light: new Uniform(0), aspect: new Uniform(1),
    },
    vertexShader: flat,
    fragmentShader: `
      varying vec2 vUV;
      uniform sampler2D src;
      uniform sampler2D haze;
      uniform vec3 tint;
      uniform vec2 point;
      uniform float amount;
      uniform float aspect;
      uniform float light;
      void main() {
        vec2 xy = vUV - .5;
        vec2 p = xy * vec2(aspect,1.);
        vec3 original = texture2D(src, .5 + xy * (1.-.07*amount)).rgb;
        vec3 blur = texture2D(haze,.5+xy*.89+point*.021).rgb;
        float halo = exp(-2.7 * dot(p,p));
        vec2 q = p - vec2(.22,-.1) - .055*point;
        float rearLight = exp(-3.9 * dot(q,q));
        float beam = exp(-pow(abs(4.5*(p.y*.84 + .69*p.x + .12 - .13*point.x)),2.));
        float grain = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))) - .5;
        vec3 dark = vec3(.019,.02,.025) + .29*blur + halo*.035;
        dark += tint*(.096*rearLight + .017*beam) + .026*beam*halo;
        dark += (.023*grain) - .018*smoothstep(.32,.68,length(xy));
        dark *= (1.-.32*light);
        gl_FragColor = vec4(mix(original,dark,amount),1.);
      }
    `,
  });
}
