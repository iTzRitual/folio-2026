import {
  DoubleSide, ShaderMaterial, Uniform, type Texture, type Vector2,
} from "three";
import { recordSurface, waxUniforms } from "@/lib/vinylStock";
import { catalogue, shelfLayout } from "./catalogue";
import { jacketStock } from "./jacketStock";

const vertexShader = `
  varying vec2 st;
  #ifdef JACKET
    attribute vec4 foldData;
    uniform float lift;
    varying vec4 panel;
  #endif
  varying vec3 surface;
  varying vec3 eye;
  varying vec3 radial;

  void main() {
    st = uv;
    vec3 sheet = position;
    #ifdef JACKET
      panel = foldData;
      sheet.z += foldData.y * lift;
    #endif
    surface = normalize(normalMatrix * normal);
    radial = normalMatrix * vec3(position.xy, 0.);
    vec4 p = modelViewMatrix * vec4(sheet, 1.);
    eye = -p.xyz;
    gl_Position = projectionMatrix * p;
  }
`;

const pigment = `
  uniform float seed;
  float hash(vec2 p) {
    vec3 n = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
    n += dot(n, n.yzx + 33.33);
    return fract((n.x + n.y) * n.z);
  }

  float noise2d(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x),
               mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
  }

  float bell(float x) { return exp(-x * x); }
`;

const stock = pigment + `
  uniform vec2 pointer;
  uniform float light;
  varying vec2 st;
  varying vec3 surface;
  varying vec3 eye;

  vec3 exposure(float l) {
    return mix(vec3(.44, .515, .64), vec3(.993, .987, .978), l);
  }
`;

const sleeve = stock + `
  uniform sampler2D artwork;
  uniform sampler2D reverseFace;
  uniform sampler2D spines;
  uniform float hasSpines;
  uniform bool useSheet;
  uniform float frontInk;
  uniform float rearInk;
  uniform vec2 aperture;
  uniform float lap;
  uniform float scoreLine;
  uniform float gloss;
  uniform float wear;
  uniform float focus;
  uniform float loaded;
  uniform float lift;
  varying vec4 panel;

  vec3 coverInk(vec4 ink) {
    #ifdef DESK
      return sRGBTransferOETF(ink).rgb;
    #else
      return ink.rgb;
    #endif
  }

  vec4 jacketColor(vec3 color) {
    #ifdef DESK
      return linearToOutputTexel(sRGBTransferEOTF(vec4(color,1.)));
    #else
      return vec4(color,1.);
    #endif
  }

  vec4 frontAt(vec2 uv) {
    if (useSheet) {
      const float columns = ${shelfLayout.columns.toFixed(1)};
      const float bleed = ${(shelfLayout.bleed / (shelfLayout.size + 2 * shelfLayout.bleed)).toFixed(8)};
      vec2 cell = vec2(mod(seed - 1., columns), columns - 1. - floor((seed - 1.) / columns));
      uv = (cell + mix(vec2(bleed), vec2(1. - bleed), uv)) / columns;
    }
    return texture2D(artwork, uv);
  }

  vec3 spinePrint() {
    float u = mix(.003,.997,1.-st.y);
    float v = (seed-.5+(.5-panel.w)*.89)/${catalogue.length.toFixed(1)};
    return texture2D(spines,vec2(u,1.-v)).rgb;
  }

  vec3 foldedEdge(vec3 n, vec3 ray, vec3 illumination) {
    float section = abs(panel.x);
    float t = section > 2.5 && section < 3.5 ? st.y : st.x;
    float fibre = hash(floor(st*vec2(819.,1471.)) + seed) - .5;
    float across = abs(t - .5);
    float bevel = smoothstep(.34,.485,across);
    float gleam = pow(max(dot(ray,normalize(vec3(-.65,.71,.24))),0.),14.);
    vec3 front = coverInk(frontAt(vec2(.003,st.y)));
    if (section < 2.5) {
      vec3 ink = mix(front,spinePrint(),hasSpines);
      float skim = .024 * bevel + .095*gleam + .018*fibre;
      return (ink * (1.-.21*bevel) + vec3(.79,.88,1.)*skim) * illumination;
    }
    vec2 sampleAt = section > 3.5 ? vec2(.998,st.y) : vec2(st.x,panel.x > 0. ? .998 : .002);
    front = coverInk(frontAt(sampleAt));
    vec3 rear = coverInk(texture2D(reverseFace,vec2(1.-sampleAt.x,sampleAt.y)));
    vec3 color = mix(rear,front,max(1.-rearInk,smoothstep(.47,.53,t)));
    float raw = section > 3.5 ? .68 : .122;
    float contact = exp(-2.8*panel.z);
    float grain = .82+.11*fibre+.065*abs(n.y);
    color = mix(color,vec3(.785,.727,.637),raw*.78);
    color = mix(vec3(.026,.019,.016),color*grain,contact);
    return illumination*(color + (.027*bevel+.059*gleam)*contact);
  }

  void main() {
    vec3 n = normalize(surface);
    vec3 v = normalize(eye);
    float facing = max(dot(n, v), 0.);
    vec3 r = reflect(-v, n);
    float angle = 1. - facing;
    float level = mix(.11 * focus, .94 + .06 * focus, light);
    vec3 illumination = exposure(level);
    illumination *= .85 + .15 * smoothstep(-.4, .9, dot(n, normalize(vec3(-.5, .61, .8))));

    if (panel.x == 0.) {
      gl_FragColor = jacketColor(coverInk(frontAt(st))*illumination);
      return;
    }
    if (abs(panel.x) > 1.5) {
      gl_FragColor = jacketColor(foldedEdge(n,r,illumination));
      return;
    }

    vec2 uv = vec2(panel.x > 0. ? st.x : 1. - st.x, st.y);
    float windowSize = panel.x > .5 ? aperture.x : aperture.y;
    float bore = length(st - .5) - windowSize;
    if (windowSize > 0. && bore < 0.) discard;
    vec2 edge = min(uv, 1. - uv);
    float d = min(edge.x, edge.y);
    if (windowSize > 0.) d = min(d, bore);
    float px = clamp(length(fwidth(uv)) * .48, .00035, .006);
    vec2 p = uv + vec2(seed, seed * .71);
    float tooth = hash(floor(p * 868.)) - .5;
    float pulp = noise2d(p * 151.) - .5;
    float fibres = noise2d(vec2(p.x + .086 * p.y, p.y) * vec2(780., 43.)) - .5;
    float sharp = 1. - smoothstep(.0012, .006, px);
    float grain = sharp * (.061 * tooth + .032 * fibres) + .045 * pulp;
    float edgeWear = noise2d(p * 63.);
    float corner = 1. - smoothstep(.0, .058, length(edge));
    float abrasion = wear*(.00032 + .0015 * edgeWear * edgeWear + .0045 * corner)
                    * (.93 + .86 * tooth + .51 * pulp);
    float wrapInk = hasSpines * (1.-smoothstep(.416,.5,abs(panel.w-.5)));
    float scuff = (1. - smoothstep(abrasion - px, abrasion + px, d)) * (1.-wrapInk*.96);

    float hinge = uv.x - scoreLine - .00043 * pulp;
    float ridge = bell(hinge / (.0024 + px));
    float edgeLight = smoothstep(.015,.74,angle);
    float rollover = edgeLight * (1.-smoothstep(.0,.017,d));
    vec2 fold = mix(uv, 1. - uv, step(vec2(.5), fract(seed * vec2(.43, .71))));
    float cornerLine = dot(fold, vec2(.73, 1.)) - .048 - .036 * fract(seed * .32) + .0007 * pulp;
    float crease = bell(cornerLine / (.00076 + px)) * (.54 + .46 * edgeWear);
    float radius = length(uv - .5);
    float press = (radius - .477 + .0016 * pulp) / .012;
    float ring = bell(press) * (.38 + .62 * edgeWear) * (1. - .48 * lift);
    float relief = (.052 + .113*wear) * ridge + .126 * crease*wear + .052 * press * ring * wear + .18*rollover;

    vec3 paper = vec3(.266,.246,.232) + .028*pulp;
    vec3 ink = panel.x > 0. ? mix(paper,coverInk(frontAt(st)),frontInk)
                          : mix(paper,coverInk(texture2D(reverseFace, st)),rearInk);
    if (wrapInk > .0) ink = mix(ink,spinePrint(),wrapInk);
    float seam = lap*exp(-abs(uv.x)*24.);
    vec3 pigment = mix(paper, ink, loaded) * (1.-.32*seam);
    pigment *= (1. + grain) * (1. - relief);
    pigment += .029 * ring * wear + .058 * bell((hinge + .0031) / (.0014 + px));
    pigment += .08 * wear * bell((cornerLine + .0021) / (.0008 + px));
    pigment = mix(pigment, vec3(.885, .824, .724) + .14 * tooth, .72 * scuff);

    float bow = (uv.y - .42) * (uv.y - .42) * .14 + .027 * ring * press;
    float curl = bell((1. - uv.x) * 12.) * (.018 + .14 * lift);
    float glint = r.x - r.y * .57 + .25 * st.x - .2 * st.y + bow + curl
                - dot(pointer, vec2(.29, -.145)) + .014 * fibres + .006 * tooth;
    float sheet = .064 * bell((glint - .23) * (2.9 + 1.8 * gloss)) + .065 * gloss * bell((glint - .255) * 19.);
    float film = smoothstep(.23, .47, fibres + .1 * tooth) * sharp;
    vec3 moon = vec3(.69, .827, 1.) * (sheet * (1. + .53 * film) + .085 * angle * angle);
    vec3 lamp = vec3(1., .682, .414) * bell((glint + .39) * 7.) * (.018 + .068 * st.x);
    vec3 sheen = (moon + lamp) * (.4 + .74 * gloss) * (.53 + .47 * focus) * (.68 + .32 * light);
    float wrap = bell((angle-.192)/.157)*(1.-smoothstep(0.,.019,d));
    sheen += vec3(.139, .154, .169)*wrap*(.63+.32*gloss) +
      vec3(.042, .051, .067)*bell((d - .0016) / (.00095 + px))*(.6+.4*st.y);
    float shelf = mix(.73 + .27 * st.y, 1., light);
    vec3 color = pigment * illumination * shelf;
    gl_FragColor = jacketColor(color + sheen * (1. - color * .76));
  }
`;

const lacquer = stock + recordSurface + `
  uniform sampler2D labelMap;
  uniform sampler2D opposite;
  uniform vec2 hasLabel;
  uniform float atDeck;
  uniform float inHand;
  varying vec3 radial;

  float cut(float radius, float scale, float width) {
    return cos(scale * radius) * (1. - smoothstep(1.6, 4.5, width * scale));
  }

  float reflection(vec3 tangent, vec3 ray, vec3 n, vec3 v, float rough) {
    vec3 h = normalize(ray + v);
    float d = dot(h, tangent);
    float mainBeam = bell(d * rough);
    float edgeBeam = bell((abs(d) - .042) * 55.);
    return (.53 * mainBeam + .35 * bell(d * 6.) + .12 * edgeBeam)
         * smoothstep(-.4, .55, dot(n, ray));
  }

  void main() {
    vec2 p = st * 2. - 1.;
    float radius = length(p);
    float width = clamp(fwidth(radius), .0001, .055);
    if (radius < .0238) discard;
    vec3 n = normalize(surface) * (gl_FrontFacing ? 1. : -1.);
    vec3 v = normalize(eye);
    float facing = max(dot(n, v), 0.);
    float grazing = 1. - facing;
    float dust = hash(floor(p * 567.) + seed) - .5;

    if (stock < 7.5 && radius < .336 + width * .5) {
      vec2 uv = vec2(gl_FrontFacing ? p.x : -p.x, p.y) / .672 + .5;
      vec3 sampleInk = gl_FrontFacing ? texture2D(labelMap,uv).rgb : texture2D(opposite,uv).rgb;
      float hasInk = gl_FrontFacing ? hasLabel.x : hasLabel.y;
      vec3 ink = mix(vec3(.116,.115,.126),sampleInk,hasInk);
      float emboss = .05 * bell((radius - .222) / (.003 + width))
                   - .075 * bell((radius - .229) / (.003 + width));
      float hole = smoothstep(.0238, .0255 + width, radius);
      vec3 label = ink * (1. + emboss + dust * .05) * mix(.43, 1., hole);
      float bevel = smoothstep(.336 - width * .5, .336 + width * .5, radius);
      gl_FragColor = vec4(mix(label * exposure(light) * (.87 + .13 * facing), vec3(.064), bevel), inHand);
      return;
    }

    vec3 spoke = normalize(radial);
    vec3 tangent = normalize(cross(n, spoke));
    vec3 windowRay = normalize(vec3(-.84 + .2 * pointer.x, .58 + .28 * pointer.y, .63));
    windowRay = normalize(mix(windowRay,vec3(-.08,.94,.46),atDeck));
    vec3 lampRay = normalize(vec3(.91 + .14 * pointer.x, .24 - .25 * pointer.y, .48));
    float cold = reflection(tangent, windowRay, n, v, 18.);
    float warm = reflection(tangent, lampRay, n, v, 23.);
    float litSide = .79 + .21 * dot(spoke, windowRay);
    float rim = smoothstep(.91, 1., radius);
    float runout = .405 + .038 * fract(seed * .61);
    float tracks = radius * (4.8 + 2.7 * fract(seed * .81)) + .08 * sin(radius * 28. + seed);
    float gap = abs(fract(tracks) - .5);
    float land = smoothstep(.0, .016 + width * 4., gap);
    float band = smoothstep(runout, runout + width, radius) * (1. - smoothstep(.95, .95 + width, radius));
    float grooves = land * band;
    float pitch = cut(radius, 857., width) + .42 * cut(radius, 427., width);
    float depth = noise2d(vec2(radius * 98., seed));
    float grain = (.027 * pitch + .052 * (depth - .5)) * grooves;
    vec3 moonlight = vec3(.52, .71, .98) * cold * litSide;
    vec3 tungsten = vec3(1., .644, .35) * warm * (.095 + .12 * rim + .045 * dot(spoke, lampRay));
    vec3 iridescence = .5 + .5 * cos(dot(tangent, windowRay) * 43. - radius * 9. + vec3(.15, 2.2, 4.3));
    vec3 sheen = moonlight * (.535 + .145 * iridescence * grooves) + tungsten;
    sheen = mix(sheen,vec3(.379,.401,.445) * cold,atDeck);
    sheen *= .39 + .54 * grooves + .35 * rim + grain * 2.8;
    float lip = bell((radius - .981) / (.003 + width * .45));
    float edge = bell((radius - .996) / (.001 + width * .45));
    float bead = bell((radius - .342) / (.002 + width * .35));
    vec3 black = vec3(.039, .043, .057) + .026 * grooves + .32 * grain + dust * .009;
    vec3 contour = vec3(.68, .80, 1.) * (.098 * lip + .245 * edge + .094 * bead + .175 * grazing * grazing);
    vec2 coord = gl_FrontFacing || (stock > 5.5 && stock < 7.5) ? p : vec2(-p.x,p.y);
    vec4 body = resin(coord,radius,grooves,grain,cold,black);
    vec3 color = body.rgb + sheen * (stock > .5 ? .75 : 1.) + contour * (.6 + .4 * cold);
    gl_FragColor = vec4(color * mix(.635, 1., light), inHand*body.a);
  }
`;

export const shelfLight = .12;
export const deskLight = .48;

export function jacket(index: number, texture: Texture, pointer: Vector2, desk = false) {
  const album = catalogue[index];
  const card = new ShaderMaterial({
    defines: desk ? { JACKET: 1, DESK: 1 } : { JACKET: 1 },
    name: "Sleeve · " + album.title,
    vertexShader,
    fragmentShader: sleeve,
    toneMapped: false,
    uniforms: {
      pointer: new Uniform(pointer),
      seed: new Uniform(index + 1),
      artwork: new Uniform(texture),
      reverseFace: new Uniform(texture),
      spines: new Uniform(texture),
      hasSpines: new Uniform(0),
      useSheet: new Uniform(false),
      scoreLine: new Uniform(album.format === "box" ? -.1 : .009 + album.depth*.31),
      frontInk: new Uniform(1),
      rearInk: new Uniform(0),
      aperture: new Uniform([0,0]),
      lap: new Uniform(0),
      gloss: new Uniform(jacketStock[album.id].gloss),
      wear: new Uniform(jacketStock[album.id].wear),
      focus: new Uniform(0),
      loaded: new Uniform(1),
      light: new Uniform(0),
      lift: new Uniform(0),
    },
  });
  return { card, dispose: () => card.dispose() };
}

export function wax(index: number, texture: Texture, pointer: Vector2) {
  return new ShaderMaterial({
    name: "Vinyl · " + catalogue[index].title,
    vertexShader,
    fragmentShader: lacquer,
    side: DoubleSide,
    toneMapped: false,
    transparent: true,
    uniforms: {
      ...waxUniforms(texture),
      pointer: new Uniform(pointer),
      seed: new Uniform(index+1),
      labelMap: new Uniform(texture),
      opposite: new Uniform(texture),
      hasLabel: new Uniform([0,0]),
      atDeck: new Uniform(0),
      inHand: new Uniform(1),
      light: new Uniform(0),
    },
  });
}
