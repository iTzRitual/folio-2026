import {
  CanvasTexture, DoubleSide, ShaderMaterial, Uniform, Vector3,
  type Texture, type Vector2,
} from "three";
import { catalogue } from "./catalogue";

type Imprint = {
  paper: string;
  ink: string;
  face: string;
  crop: [number, number, number];
  gloss: number;
  spine: "split" | "block" | "center" | "rule";
  caps?: boolean;
  top?: boolean;
};

const imprints: Record<string, Imprint> = {
  "one-love": {
    paper: "#a7b6c8", ink: "#161924", face: "900 1em Arial",
    crop: [.5, .253, 1.04], gloss: .84, spine: "split", caps: true,
  },
  "clash-relay": {
    paper: "#dbf208", ink: "#12110c", face: "italic 1000 1em Arial",
    crop: [.498, .52, .52], gloss: .44, spine: "block", caps: true, top: true,
  },
  "no-stairwell-light": {
    paper: "#1d1b19", ink: "#eee9df", face: "bold 1em 'Courier New'",
    crop: [.714, .531, .555], gloss: .31, spine: "rule", caps: true,
  },
  "fluid-index": {
    paper: "#123592", ink: "#d0eafb", face: "1em 'Helvetica Neue', Arial",
    crop: [.502, .595, 1.108], gloss: 1, spine: "center", top: true,
  },
  "half-a-field": {
    paper: "#f4edd9", ink: "#243731", face: "italic 1em Georgia",
    crop: [.5, .452, .946], gloss: .24, spine: "split", top: true,
  },
  "overload-practice": {
    paper: "#d84321", ink: "#191612", face: "900 1em Impact, Arial",
    crop: [.397, .394, .608], gloss: .48, spine: "rule", caps: true,
  },
  "vespertine-fold": {
    paper: "#331827", ink: "#ffdadf", face: "1em Georgia",
    crop: [.29, .633, 1.026], gloss: .57, spine: "center",
  },
  "subway-pollen": {
    paper: "#53e5cd", ink: "#221948", face: "bold 1em 'Arial Black', Arial",
    crop: [.576, .593, .452], gloss: .76, spine: "block", caps: true,
  },
};

function typeset(album: typeof catalogue[number], style: Imprint, scale: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024 * scale;
  canvas.height = 320 * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale,scale);
  const { ink, paper, face, spine } = style;
  const title = style.caps ? album.title.toUpperCase() : album.title;
  const artist = style.caps ? album.artist.toUpperCase() : album.artist;
  const year = String(album.year);
  const sans = "bold 1em Arial";
  const fill = (x: number, y: number, w: number, h: number, color = ink) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const print = (text: string, x: number, y: number, size: number, width: number,
    align: CanvasTextAlign = "left", font = face, color = ink) => {
    ctx.font = font.replace("1em", size + "px");
    ctx.fillStyle = color;
    ctx.textAlign = align;
    const m = ctx.measureText(text);
    ctx.fillText(text, x, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, width);
  };

  fill(0, 0, 1024, 320, paper);
  if (spine === "center") {
    print(artist + "     /     " + title, 512, 16, 20, 820, "center");
  } else if (spine === "block") {
    fill(0, 0, 260, 32);
    print(artist, 130, 16, 21, 228, "center", face, paper);
    print(title, 283, 16, 22, 590);
  } else if (spine === "rule") {
    print(title, 25, 16, 21, 330);
    fill(375, 15, 265, 2);
    print(artist, 660, 16, 19, 255);
  } else {
    print(artist, 26, 16, 20, 320, "left", style.caps ? face : "1em Georgia");
    print(title, 512, 16, 21, 340, "center");
  }
  print(year, 998, 16, 16, 60, "right", sans);

  const centered = spine === "center" || spine === "split";
  ctx.save();
  ctx.translate(32, 80);
  ctx.beginPath();
  ctx.rect(0, 0, 656, 216);
  ctx.clip();
  fill(0, 0, 656, 216, "#000");
  const line = (text: string, y: number, height: number, font = face) => {
    ctx.save();
    ctx.font = font.replace("1em", "100px");
    ctx.textAlign = "left";
    const m = ctx.measureText(text);
    ctx.translate(12, y + 7);
    ctx.scale(632 / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight),
      (height - 14) / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent));
    ctx.fillStyle = "#fff";
    ctx.fillText(text, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
    ctx.restore();
  };
  if (album.id === "one-love") {
    line("XLT 47", 0, 96);
    print(artist, 12, 125, 34, 340, "left", face, "#fff");
    print(title, 644, 125, 34, 240, "right", face, "#fff");
    print("XL RECORDINGS", 12, 183, 28, 330, "left", sans, "#fff");
    print("UK   /   12″   /   " + year, 644, 183, 28, 250, "right", sans, "#fff");
  } else {
    line(title, 0, 132);
    line(artist, 132, 76, style.caps ? sans : face);
  }
  ctx.restore();

  ctx.save();
  ctx.translate(880, 176);
  if (centered) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = spine === "split" ? 2 : 5;
    ctx.beginPath();
    ctx.arc(0, 0, 132, 0, 2 * Math.PI);
    ctx.stroke();
    print(artist, 0, -89, 18, 162, "center", sans);
    print(title, 0, -48, 34, 222, "center");
    fill(-49, 45, 98, 1.5);
  } else {
    fill(-144, -144, 288, 117);
    print(title, 0, -68, 42, 213, "center", face, paper);
    print(artist, 0, 45, 24, 195, "center", face);
  }
  print(year, 0, 86, 18, 100, "center", sans);
  ctx.restore();

  const atlas = new CanvasTexture(canvas);
  atlas.anisotropy = 4;
  return atlas;
}

const vertexShader = `
  varying vec2 st;
  varying vec3 face;
  varying vec3 surface;
  varying vec3 eye;
  varying vec3 radial;

  void main() {
    st = uv;
    face = normal;
    surface = normalize(normalMatrix * normal);
    radial = normalMatrix * vec3(position.xy, 0.);
    vec4 p = modelViewMatrix * vec4(position, 1.);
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
  uniform sampler2D plate;
  uniform vec2 pointer;
  uniform float light;
  varying vec2 st;
  varying vec3 surface;
  varying vec3 eye;

  vec3 printed(vec2 pixel) {
    return texture2D(plate, vec2(pixel.x / 1024., 1. - pixel.y / 320.)).rgb;
  }

  vec3 exposure(float l) {
    return mix(vec3(.44, .515, .64), vec3(.993, .987, .978), l);
  }
`;

const albumSeed = (id: string) => (catalogue.findIndex(album => album.id === id) + 1).toFixed(1);

const sleeve = stock + `
  uniform sampler2D artwork;
  uniform vec3 crop;
  uniform float masthead;
  uniform float gloss;
  uniform float focus;
  uniform float loaded;
  uniform float lift;
  varying vec3 face;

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

  float boxInk(vec2 p, vec2 span) {
    vec2 d = abs(p) - span * .5;
    vec2 aa = max(fwidth(d) * .55, vec2(.0001));
    vec2 m = 1. - smoothstep(-aa, aa, d);
    return m.x * m.y;
  }

  float typeStrip(vec2 p, vec2 center, vec2 span, float y, float h) {
    vec2 q = (p - center) / span + .5;
    vec2 pixel = vec2(36., 82. + y) + clamp(q, 0., 1.) * vec2(648., h - 4.);
    return printed(pixel).r * boxInk(q - .5, vec2(1.));
  }

  float titleInk(vec2 p, float x, float y, float w, float h) {
    return typeStrip(p, vec2(x,y), vec2(w,h), 0., 132.);
  }

  float artistInk(vec2 p, float x, float y, float w, float h) {
    return typeStrip(p, vec2(x,y), vec2(w,h), 132., 76.);
  }

  float registerMark(vec2 p) {
    vec2 q = abs(p);
    float plus = max(boxInk(q, vec2(.048,.0022)), boxInk(q, vec2(.0022,.048)));
    float ring = abs(length(q) - .014);
    float px = max(.0001, fwidth(ring));
    return max(plus, 1. - smoothstep(.001 - .45 * px, .001 + .55 * px, ring));
  }

  vec3 scan(vec2 p) {
    vec2 t = crop.xy + vec2(p.x, -p.y) * crop.z;
    return coverInk(texture2D(artwork, t));
  }

  float screenDots(vec2 p, float amount) {
    vec2 lattice = mat2(.8, .6, -.6, .8) * p;
    float px = max(.001, max(fwidth(lattice.x), fwidth(lattice.y)));
    float d = length(fract(lattice) - .5);
    float r = .562 * sqrt(amount) + .11 * smoothstep(.75, 1., amount);
    float halftone = 1. - smoothstep(r - .52 * px, r + .52 * px, d);
    float fade = smoothstep(.24, .51, px);
    return mix(halftone * smoothstep(0., .045, amount), amount, fade);
  }

  vec3 reversePrint(vec2 uv) {
    vec2 p = vec2(uv.x, 1. - uv.y);
    vec3 coal = vec3(.077, .067, .071);
    vec3 cream = vec3(.96, .929, .837);
    vec3 silver = vec3(.796, .856, .945);
    vec3 red = vec3(.96, .23, .105);

    if (seed == ${albumSeed("one-love")}) {
      vec3 night = vec3(.052, .079, .137);
      vec2 q = p - vec2(.5, .411);
      vec3 metal = scan(q);
      float amount = smoothstep(.02, .38, abs(metal.g - .567));
      amount *= (1. - smoothstep(.19, .23, abs(q.y))) * (1. - smoothstep(.39, .475, abs(q.x)));
      float rulings = abs(fract(105. * p.y) - .5);
      float aa = clamp(fwidth(p.y) * 55., .01, .5);
      float cut = 1. - smoothstep(.4 * amount - aa, .4 * amount + aa, rulings);
      float etch = mix(amount, cut, .61 * (1. - smoothstep(.19, .41, aa))) * smoothstep(.0, .13, amount);
      vec3 color = mix(night, silver, etch);
      float name = typeStrip(p, vec2(.5,.091), vec2(.895,.074), 96., 58.);
      float number = typeStrip(p, vec2(.50,.782), vec2(.895,.163), 0., 96.);
      float release = typeStrip(p, vec2(.5,.918), vec2(.895,.068), 154., 58.);
      float rule = boxInk(vec2(p.x - .5, abs(p.y - .403) - .26), vec2(.864,.0025));
      return mix(color, silver, max(max(name, release), max(number, rule)));
    }

    if (seed == ${albumSeed("clash-relay")}) {
      vec3 pink = vec3(.996, .106, .395);
      vec3 acid = vec3(.91, .988, .025);
      vec2 q = p - vec2(.5, .50);
      q.y += .084 * q.x;
      vec3 mask = scan(q);
      float stencil = 1. - smoothstep(.19, .38, mask.r);
      float eyes = smoothstep(-.01, .33, mask.b - mask.g) * smoothstep(.46, .74, mask.r);
      float trap = 1. - smoothstep(.19, .38, scan(q + vec2(.018,.012)).r);
      vec3 color = mix(mix(pink, acid, max(trap, eyes)), coal, stencil);
      float panel = 1. - smoothstep(.276, .28, abs(q.y));
      color = mix(pink, color, panel);
      float slug = boxInk(q - vec2(-.278,-.349), vec2(.325,.086));
      color = mix(color, acid, slug);
      float words = max(titleInk(q,.0,.371,.929,.135), artistInk(q,-.278,-.349,.274,.055));
      float mark = registerMark(q - vec2(.393,-.358));
      return mix(color, coal, max(words,mark));
    }

    if (seed == ${albumSeed("no-stairwell-light")}) {
      vec3 black = vec3(.085, .082, .079);
      vec2 q = (p - vec2(.179,.073)) / vec2(.757,.755);
      float strip = clamp(floor(q.x * 3.), 0., 2.);
      float window = boxInk(vec2(fract(q.x * 3.), q.y) - .5, vec2(.958,1.))
                   * boxInk(q - .5, vec2(1.));
      vec3 raw = scan((q - .5) * vec2(.92,.92) + vec2(.0, .038 * (strip - 1.)));
      float value = smoothstep(.045, .78, raw.g);
      float proof = strip < .5 ? 1. - value : strip < 1.5 ? smoothstep(.10,.43,value) : sqrt(value);
      vec3 color = mix(black, cream, proof * window);
      float text = titleInk(vec2(1. - p.y, p.x),.55,.105,.795,.063);
      float credit = artistInk(p,.795,.905,.277,.034);
      float chip = (p.x - .184) / .046;
      float stripInk = boxInk(p - vec2(.322,.904), vec2(.276,.031));
      vec3 tone = chip < 1. ? red : cream * (1.13 - .164 * floor(chip));
      return mix(mix(color, cream, max(text, credit)), tone, stripInk);
    }

    if (seed == ${albumSeed("fluid-index")}) {
      vec3 cobalt = vec3(.023, .108, .451);
      vec3 cyan = vec3(.5, .96, .994);
      vec2 q = p - vec2(.50,.55);
      vec3 chrome = coverInk(texture2D(artwork, crop.xy + vec2(q.x,-q.y) * crop.z, 1.3));
      float value = smoothstep(.105, .965, chrome.r);
      float contour = value * 7.;
      float thickness = clamp(fwidth(contour), .02, .75);
      float edge = abs(fract(contour) - .5);
      float mesh = (1. - smoothstep(.015, .062 + thickness, edge)) * min(1., .54 / thickness);
      float grid = min(abs(fract(q.x * 12. + .5) - .5), abs(fract(q.y * 12. + .5) - .5));
      float graph = .16 * (1. - smoothstep(.0, .032, grid));
      float field = boxInk(q, vec2(.85,.702));
      vec3 color = mix(cobalt, cyan, max(graph, .21 * value + .79 * mesh) * field);
      float words = max(titleInk(p,.265,.112,.404,.072), artistInk(p,.824,.119,.218,.038));
      float marks = registerMark(abs(q) - vec2(.425,.351));
      return mix(color, vec3(.91,.982,1.), max(words, marks));
    }

    if (seed == ${albumSeed("half-a-field")}) {
      vec3 pine = vec3(.053, .215, .185);
      vec3 jade = vec3(.415, .631, .538);
      vec3 ochre = vec3(.944, .352, .157);
      vec2 q = p - vec2(.5,.53);
      vec3 field = scan(q);
      float key = 1. - smoothstep(.16,.76,field.r);
      float wash = 1. - smoothstep(.103,.363,field.g);
      float birds = 1. - smoothstep(.48,.81,field.r);
      float horizon = boxInk(q, vec2(.81,.496));
      float layer = screenDots(p * 96., key);
      vec3 color = mix(cream, jade, horizon * max(layer, .39 * birds));
      color = mix(color, pine, horizon * min(key, screenDots(p * 78., wash)));
      float text = titleInk(p,.339,.153,.51,.092);
      float credit = artistInk(p,.795,.875,.22,.038);
      float x = (p.x - .095) / .062;
      float block = boxInk(vec2(fract(x) - .5,p.y - .875),vec2(.92,.048));
      vec3 sampleInk = x < 1. ? ochre : x < 2. ? jade : pine;
      color = mix(color, sampleInk, block * step(.0,x) * step(x,3.));
      return mix(color, pine, max(text, credit));
    }

    if (seed == ${albumSeed("overload-practice")}) {
      vec2 q = p - vec2(.5,.398);
      float lane = clamp(floor(q.y * 5. + 1.5), 0., 2.);
      float offset = .035 * (lane + 1.);
      vec2 block = vec2(q.x, fract(q.y * 5. + .5) - .5);
      float roller = boxInk(block,vec2(.89,.94)) * boxInk(q,vec2(.9,.6));
      vec2 src = block * vec2(1.,.248);
      float under = smoothstep(.18,.63,scan(src).r);
      float key = smoothstep(.21,.56,scan(src + vec2(offset,.0)).r);
      vec3 paper = vec3(.90,.853,.74);
      vec3 color = mix(paper, red, under * roller);
      color = mix(color, coal, key * roller * step(.5,lane));
      float text = titleInk(p,.50,.798,.919,.148);
      float byline = artistInk(p,.168,.916,.229,.047);
      float bar = boxInk(p - vec2(.629,.916), vec2(.626,.037));
      float bars = 24. * p.x + 14. * p.y;
      float breaks = 1. - smoothstep(.34 - .5 * fwidth(bars), .34 + .5 * fwidth(bars), abs(fract(bars) - .5));
      return mix(color, coal, max(text, max(byline,bar * breaks)));
    }

    if (seed == ${albumSeed("vespertine-fold")}) {
      vec3 mulberry = vec3(.184, .045, .12);
      vec3 rose = vec3(.90, .315, .539);
      vec3 silk = vec3(1., .806, .794);
      vec2 q = p - vec2(.5,.433);
      vec2 petal = vec2(abs(q.x), q.y);
      vec3 bloom = scan(vec2(.151 - petal.x, petal.y + .067 * petal.x));
      float tone = smoothstep(.24, .93, bloom.r);
      float dots = screenDots(p * 87., smoothstep(.14,.66,bloom.g));
      float fold = smoothstep(.001, .004, petal.x);
      float border = boxInk(q,vec2(.846,.684));
      vec3 color = mix(mulberry, rose, tone * border * fold);
      color = mix(color, silk, dots * border * fold);
      float title = titleInk(p,.50,.851,.539,.072);
      float author = artistInk(p,.5,.933,.193,.032);
      return mix(color, silk, max(title, author));
    }

    vec3 violet = vec3(.178,.106,.315);
    vec3 mint = vec3(.302,.915,.775);
    vec3 lemon = vec3(1.,.823,.131);
    vec2 spread = (p - vec2(.066,.062)) / vec2(.868,.735);
    vec2 tile = fract(spread * 2.) - .5;
    float frame = boxInk(spread - .5, vec2(1.)) * boxInk(tile, vec2(.964,.961));
    vec3 art = scan(tile * vec2(1., .847));
    float key = 1. - smoothstep(.19,.42,max(art.g,art.r));
    float yellow = smoothstep(.13,.41,art.r - art.b);
    float lilac = smoothstep(.15,.31,art.b - art.g);
    vec3 orange = mix(vec3(1.,.357,.084),lemon,smoothstep(.55,.79,art.g));
    vec3 purple = vec3(.55,.356,.963);
    vec3 warm = mix(cream, orange, yellow);
    vec3 cool = mix(cream, purple, lilac);
    vec3 print = spread.x < .5 ? warm : cool;
    print = mix(print, violet, key * screenDots(p * 99., .235));
    if (spread.y > .5) print = mix(spread.x < .5 ? cream : mix(warm, purple, lilac), violet, key);
    vec3 color = mix(mint, print, frame);
    float title = titleInk(p,.347,.896,.599,.084);
    float credit = artistInk(p,.843,.896,.197,.052);
    return mix(color, violet, max(title, credit));
  }

  vec3 foldedEdge(vec2 uv, float across) {
    float fuzz = hash(floor(uv * vec2(1300., 31.)) + seed);
    float lip = smoothstep(.29, .47, across);
    vec3 base = printed(vec2(uv.x * 1024., 28. - uv.y * 24.));
    if (face.x > .5) {
      float mouth = min(uv.x, 1. - uv.x);
      float openWidth = (.065 + .21 * lift) * smoothstep(.008, .22, mouth);
      if (across < openWidth) discard;
      base = mix(vec3(.08, .062, .05), vec3(.68, .592, .478),
                 smoothstep(openWidth, openWidth + .18, across));
    } else if (abs(face.y) > .5) {
      base = coverInk(texture2D(artwork, vec2(st.x, .5 + .497 * face.y)));
      base *= .71 + .26 * lip;
    }
    return base * (.94 + .1 * fuzz - .15 * lip) + .086 * lip;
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

    if (abs(face.z) < .5) {
      vec2 strip = abs(face.x) > .5 ? vec2(1. - st.y, st.x) : st;
      float across = abs(strip.y - .5);
      vec3 binding = foldedEdge(strip, across);
      float rim = bell((across - .452) * 29.);
      gl_FragColor = jacketColor(binding * illumination + vec3(.08, .105, .135) * rim);
      return;
    }

    vec2 uv = vec2(face.z > 0. ? st.x : 1. - st.x, st.y);
    vec2 edge = min(uv, 1. - uv);
    float d = min(edge.x, edge.y);
    float px = clamp(length(fwidth(uv)) * .48, .00035, .006);
    vec2 p = uv + vec2(seed, seed * .71);
    float tooth = hash(floor(p * 868.)) - .5;
    float pulp = noise2d(p * 151.) - .5;
    float fibres = noise2d(vec2(p.x + .086 * p.y, p.y) * vec2(780., 43.)) - .5;
    float sharp = 1. - smoothstep(.0012, .006, px);
    float grain = sharp * (.061 * tooth + .032 * fibres) + .045 * pulp;
    float edgeWear = noise2d(p * 63.);
    float corner = 1. - smoothstep(.0, .058, length(edge));
    float abrasion = (.00045 + .0018 * edgeWear * edgeWear + .005 * corner)
                    * (.93 + .86 * tooth + .51 * pulp);
    float scuff = 1. - smoothstep(abrasion - px, abrasion + px, d);
    float nick = length(edge) - .0032 + .001 * pulp;
    if (nick < 0.) discard;

    float hinge = uv.x - .014 - .00055 * pulp;
    float ridge = bell(hinge / (.00185 + px));
    vec2 fold = mix(uv, 1. - uv, step(vec2(.5), fract(seed * vec2(.43, .71))));
    float cornerLine = dot(fold, vec2(.73, 1.)) - .048 - .036 * fract(seed * .32) + .0007 * pulp;
    float crease = bell(cornerLine / (.00076 + px)) * (.54 + .46 * edgeWear);
    float radius = length(uv - .5);
    float press = (radius - .477 + .0016 * pulp) / .012;
    float ring = bell(press) * (.38 + .62 * edgeWear) * (1. - .48 * lift);
    float relief = .1 * ridge + .145 * crease + .052 * press * ring;

    vec3 ink = face.z > 0. ? coverInk(texture2D(artwork, st)) : reversePrint(st);
    vec3 pigment = mix(printed(vec2(8., 50.)), ink, loaded);
    pigment *= (1. + grain) * (1. - relief);
    pigment += .029 * ring + .04 * bell((hinge + .0026) / (.0012 + px));
    pigment += .075 * bell((cornerLine + .0021) / (.0008 + px));
    pigment = mix(pigment, vec3(.885, .824, .724) + .14 * tooth, .72 * scuff);

    float bow = (uv.y - .42) * (uv.y - .42) * .14 + .027 * ring * press;
    float curl = bell((1. - uv.x) * 12.) * (.018 + .14 * lift);
    float glint = r.x - r.y * .57 + .25 * st.x - .2 * st.y + bow + curl
                - dot(pointer, vec2(.29, -.145)) + .014 * fibres + .006 * tooth;
    float sheet = .064 * bell((glint - .23) * (2.9 + 1.8 * gloss)) + .065 * gloss * bell((glint - .255) * 19.);
    float film = smoothstep(.23, .47, fibres + .1 * tooth) * sharp;
    vec3 moon = vec3(.69, .827, 1.) * (sheet * (1. + .53 * film) + .14 * angle * angle);
    vec3 lamp = vec3(1., .682, .414) * bell((glint + .39) * 7.) * (.018 + .068 * st.x);
    vec3 sheen = (moon + lamp) * (.4 + .74 * gloss) * (.53 + .47 * focus) * (.68 + .32 * light);
    sheen += vec3(.10, .125, .16) * bell((d - .0016) / (.00095 + px)) * (.6 + .4 * st.y);
    float shelf = mix(.73 + .27 * st.y, 1., light);
    vec3 color = pigment * illumination * shelf;
    gl_FragColor = jacketColor(color + sheen * (1. - color * .76));
  }
`;

export type PictureDisc = Pick<typeof import("./zoetrope"), "zoetrope" | "printMap">;

const lacquer = (print?: PictureDisc) => stock + (print ? print.zoetrope + `
  uniform float motionPhase;
  uniform float motionInk;
` : "") + `
  uniform sampler2D labelMap;
  uniform bool usePlate;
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

    if (radius < .336 + width * .5) {
      vec2 uv = vec2(gl_FrontFacing ? p.x : -p.x, p.y) / .672 + .5;
      uv = mix(uv,vec2(.496,.498)+p*vec2(.462,.456)/.336,atDeck);
      vec3 ink = usePlate ? printed(vec2(736., 320.) + uv * vec2(288., -288.)) : texture2D(labelMap, uv).rgb;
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
    vec3 color = black + sheen + contour * (.6 + .4 * cold);
    ${print ? "color = animatedPrint(color, p, motionPhase, motionInk);" : ""}
    gl_FragColor = vec4(color * mix(.635, 1., light), inHand);
  }
`;

export function labelPrint(plate: CanvasTexture) {
  const label = document.createElement("canvas");
  label.width = label.height = 288;
  label.getContext("2d")!.drawImage(plate.image,736,32,288,288,0,0,288,288);
  return label;
}

function recordPrint(index: number, inkMap: CanvasTexture, print: PictureDisc) {
  return { image: inkMap.image as HTMLCanvasElement, stock: pigment + print.zoetrope, seed: index + 1 };
}

export function originalPressing(print: PictureDisc) {
  const album = catalogue[0];
  const atlas = typeset(album,imprints[album.id],1);
  const label = new CanvasTexture(labelPrint(atlas));
  const ink = print.printMap(0);
  const design = recordPrint(0,ink,print);
  ink.dispose();
  atlas.dispose();
  return { label, design };
}

export const sleeveDepth = .022;
export const shelfLight = .12;
export const deskLight = .48;

export function jacket(index: number, texture: Texture, pointer: Vector2, desk = false) {
  const album = catalogue[index];
  const style = imprints[album.id] ?? imprints["one-love"];
  const atlas = typeset(album, style, desk ? .25 : 1);
  const shared = {
    plate: new Uniform(atlas),
    pointer: new Uniform(pointer),
    seed: new Uniform(index + 1),
  };
  const card = new ShaderMaterial({
    defines: desk ? { DESK: 1 } : {},
    name: "Sleeve · " + album.title,
    vertexShader,
    fragmentShader: sleeve,
    toneMapped: false,
    uniforms: {
      ...shared,
      artwork: new Uniform(texture),
      crop: new Uniform(new Vector3(...style.crop)),
      masthead: new Uniform(style.top ? 1 : 0),
      gloss: new Uniform(style.gloss),
      focus: new Uniform(0),
      loaded: new Uniform(1),
      light: new Uniform(0),
      lift: new Uniform(0),
    },
  });
  return { card, shared, dispose() {
    card.dispose();
    atlas.dispose();
  } };
}

export function pressing(index: number, texture: Texture, label: Texture, pointer: Vector2, print?: PictureDisc) {
  const album = catalogue[index];
  const sleeve = jacket(index, texture, pointer);
  const source = label.image as { src?: string } | null;
  const usePlate = label === texture || /\/xlt21-aa\.jpg(?:[?#]|$)/i.test(source?.src ?? "");
  const inkMap = print?.printMap(index);
  const motion = inkMap ? {
    inkMap: new Uniform(inkMap),
    motionPhase: new Uniform(0),
    motionInk: new Uniform(0),
  } : null;
  const disc = new ShaderMaterial({
    name: "Vinyl · " + album.title,
    vertexShader,
    fragmentShader: lacquer(print),
    side: DoubleSide,
    toneMapped: false,
    uniforms: {
      ...sleeve.shared,
      ...motion,
      labelMap: new Uniform(label),
      usePlate: new Uniform(usePlate),
      atDeck: new Uniform(0),
      inHand: new Uniform(1),
      light: new Uniform(0),
    },
  });
  return {
    card: sleeve.card, disc, motion,
    print: inkMap && print ? recordPrint(index,inkMap,print) : undefined,
    dispose() {
      sleeve.dispose();
      disc.dispose();
      inkMap?.dispose();
    },
  };
}
