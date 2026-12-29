import { DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, Uniform, type Texture } from "three";

const fold = `
  uniform float amount;
  varying vec2 st;
  varying vec3 sheet;

  void main() {
    st = uv;
    vec3 p = position;
    float base = smoothstep(.025,.56,amount);
    float right = smoothstep(.27,.915,amount);
    float left = smoothstep(.47,1.,amount);
    float hinge = (1.-base)*3.087;
    float breadth = (1.-(p.x > 0. ? right : left))*3.083;
    float flap = max(0.,abs(p.x)-.25);
    float hand = sign(p.x);
    p.x += hand*flap*(cos(breadth)-1.);
    p.z += flap*sin(breadth)*hand;
    if(p.y > 0.) p.yz = mat2(cos(hinge),sin(hinge),-sin(hinge),cos(hinge))*p.yz;
    p.z += .007*sin(p.x*4.+.7)*cos(p.y*5.)+.004*sin(p.x*7.7);
    vec4 v = modelViewMatrix * vec4(p,1.);
    sheet = v.xyz;
    gl_Position = projectionMatrix * v;
  }
`;

const stock = `
  uniform float portrait;
  uniform sampler2D face;
  uniform sampler2D reverseFace;
  varying vec2 st;
  varying vec3 sheet;

  void main() {
    vec3 view = normalize(-sheet);
    vec3 n = normalize(cross(dFdx(sheet),dFdy(sheet)));
    vec2 printUV = portrait > .5 ? vec2(1.-st.y,st.x) : st;
    vec3 back = portrait > .5 ? vec3(.87,.86,.814) : texture2D(reverseFace,vec2(1.-st.x,st.y)).rgb;
    vec3 ink = gl_FrontFacing ? texture2D(face,printUV).rgb : back;
    float brightness = max(0.,dot(n,normalize(vec3(-.25,.67,.95))));
    vec2 fold = abs(vec2(min(abs(st.x-.333333),abs(st.x-.666667)),st.y-.5));
    float seam = min(fold.x,fold.y);
    float rough = 1.-smoothstep(.0,.014,seam);
    float highlight = .3*pow(max(0.,dot(reflect(-view,n),normalize(vec3(-.32,.37,.77)))),14.);
    vec3 paper = ink*(.625 + .423*brightness - rough*.146) + highlight;
    paper += (1.-smoothstep(.0,.0013,seam))*.128;
    gl_FragColor = vec4(paper,1.);
  }
`;

export function poster(proof: Texture) {
  const mesh = new Mesh(new PlaneGeometry(1.5,1,24,16),new ShaderMaterial({
    name: "Folded poster",
    vertexShader: fold,
    fragmentShader: stock,
    toneMapped: false,
    side: DoubleSide,
    uniforms: {
      portrait: new Uniform(0),
      amount: new Uniform(0),
      face: new Uniform(proof),
      reverseFace: new Uniform(proof),
    },
  }));
  mesh.visible = false;
  return mesh;
}
