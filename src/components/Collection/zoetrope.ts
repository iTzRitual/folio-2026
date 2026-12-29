import { CanvasTexture, RepeatWrapping } from "three";

type Brush = CanvasRenderingContext2D;

function paint(c: Brush, d: string, color: string, edge?: string, width = 3) {
  const shape = new Path2D(d);
  c.fillStyle = color;
  c.fill(shape);
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = width;
    c.stroke(shape);
  }
}

function speckle() {
  let n = 197;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

function engraving(c: Brush) {
  c.font = "bold 92px Georgia, serif";
  c.textAlign = "center";
  c.fillStyle = "#fff";
  c.fillText("ONE LOVE", 256, 96, 454);
}

function pincer(c: Brush) {
  const acid = "#efff06", berry = "#ff145e", carbon = "#130e18";
  for (const sign of [-1, 1]) {
    c.save();
    c.translate(128, 0);
    c.scale(sign, 1);
    paint(c, "M-2 47L19 22 17 42 100 8 68 60 113 49 74 105 85 146 40 170 31 204 9 180 -2 219Z", acid);
    paint(c, "M-2 62L34 43 21 65 93 37 63 77 103 66 64 101 68 136 37 158 24 150 -2 182Z", carbon);
    paint(c, "M4 91L41 49 34 68 72 51 24 91 29 77Z", acid);
    paint(c, "M46 164L95 140 74 164 94 159 32 220 49 184 35 191Z", berry);
    paint(c, "M6 191L12 211 0 249 0 219Z", acid);
    c.restore();
  }
  c.translate(256, 0);
  paint(c, "M15 20L131 57Q45 141 15 20Z", acid);
  paint(c, "M26 31L121 60Q48 123 26 31Z", berry);
  c.translate(160, 0);
  paint(c, "M6 97L181 7 125 71 206 47 108 126 116 96 24 134Z", acid);
  paint(c, "M8 135L95 114 75 140 180 121 124 196 132 158 6 169Z", berry);
  paint(c, "M35 105L153 45 97 90 107 75Z", carbon);
  paint(c, "M34 185L93 172 65 215 68 192Z", acid);
}

function estate(c: Brush) {
  const random = speckle();
  const block = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  const wire = (path: string, color: string, width: number) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke(new Path2D(path));
  };
  for (let x = 0; x < 640; x += 16) {
    block(x, 168 - 48 * random(), 16, 136, "#454342");
  }
  for (let i = 0; i < 5; i++) {
    const x = i * 128, roof = [59, 134, 96, 38, 160][i];
    const slope = i % 3 === 1 ? -1 : 1;
    c.save();
    c.translate(x + (slope < 0 ? 128 : 0), roof);
    c.scale(slope, 1);
    block(2, 0, 94, 240, "#b2ada3");
    block(96, 0, 32, 240, "#292727");
    block(2, 0, 125, 3, "#ede8db");
    block(25, -7, 26, 7, "#746e69");
    block(73, -22, 1.8, 22, "#eae4d7");
    block(66, -17, 15, 1.5, "#eae4d7");
    for (let y = 6; y < 256 - roof; y += 14) {
      block(1, y + 9, 94, 2, "#5e5c57");
      block(2, y + 11, 92, 1.5, "#e5e0d1");
      block(105, y, 10, 9, "#ff1207");
      for (let j = 0; j < 6; j++) {
        const a = 6 + j * 15;
        block(a, y, 11, 9, "#1c1917");
        if (random() < .58) block(a + 1, y + 1, 9, 7, "#ff1006");
        block(a + 6, y, 1.4, 9, "#68635a");
      }
    }
    c.restore();
  }
  c.fillStyle = "#0e142348";
  for (let i = 0; i < 4300; i++) {
    c.fillRect(random() * 640, random() * 256, .6 + 4 * random(), 1.4);
  }
  for (let x = -64; x < 640; x += 320) {
    block(x, 86, 5, 170, "#121115");
    block(x - 9, 94, 23, 4, "#17151a");
    wire(`M${x} 91q157 65 320 0m-320 12q158 35 320 0`, "#141313", 2.5);
    wire(`M${x + 2} 142q4 -27 33 -27`, "#16151a", 3);
    block(x + 24, 114, 18, 4, "#fff3ca");
  }
}

function field(c: Brush) {
  const random = speckle();
  const reed = "#1a3935", cream = "#fff1cd";
  c.save();
  c.beginPath();
  c.rect(0, 0, 1536, 148);
  c.clip();
  const hill = (x: number) => 92 + 8 * Math.sin(x * Math.PI / 192) + 10 * Math.cos(x * Math.PI / 256);
  for (let x = 0; x < 1536; x++) {
    const y = hill(x);
    c.fillStyle = "#699d80";
    c.fillRect(x, y - 6 - 6 * random(), 1, 80);
    c.fillStyle = "#325f53";
    c.fillRect(x, y + random() * 3, 1, 72);
    c.fillStyle = reed;
    c.fillRect(x, y + 14 + random() * 6, 1, 64);
  }
  for (const x of [115, 184, 414, 623, 698, 1060, 1105, 1361]) {
    const y = hill(x) + 17;
    c.save();
    c.translate(x, y);
    const h = .46 + .65 * random();
    c.scale(h, h);
    paint(c, "M-3 0L-1 -33 -28 -52 -2 -39 7 -73 2 -41 34 -63 5 -34 3 0Z", reed, "#6b9b84", 1);
    for (let j = 0; j < 17; j++) {
      const dx = random() * 90 - 40;
      const dy = -76 + .014 * dx * dx + random() * 16;
      for (let k = 0; k < 60; k++) {
        const a = random() * Math.PI * 2, r = Math.sqrt(random());
        c.fillStyle = k < 27 ? "#a4bf94" : k < 50 ? "#4c8a75" : "#1d4640";
        c.fillRect(dx + Math.cos(a) * r * 16, dy + Math.sin(a) * r * 14 + k * .11, random() * 7, 3.5);
      }
    }
    c.restore();
  }
  for (let j = 0; j < 3000; j++) {
    c.fillStyle = j % 3 ? "#96c69366" : "#d3d5a77e";
    c.fillRect(random() * 1536, 94 + random() * 46, random() * 18, .8);
  }
  c.restore();
  c.translate(0, 152);
  paint(c, "M5 32L47 36Q88 5 113 22C132 35 140 5 163 22L194 30 157 28Q143 26 137 36Q110 56 52 43L12 49 24 40Z", cream);
  paint(c, "M65 36Q91 47 127 32Q100 56 65 36", "#cd9961");
  c.fillStyle = "#2c3029";
  c.fillRect(153, 20, 4, 4);
  c.translate(206, 0);
  paint(c, "M56 94C49 63 8 36 4 3L25 20 17 2 38 22 33 8Q75 29 85 60L98 94Q78 105 56 94", cream);
  paint(c, "M65 85L19 24 53 60 30 18 73 70 50 25 86 82Z", "#dab888");
}

function cosmos(c: Brush) {
  const random = speckle();
  for (let layer = 0; layer < 2; layer++) {
    c.save();
    c.translate(128 + layer * 256, 128);
    const petals = layer ? 8 : 13;
    for (let i = 0; i < petals; i++) {
      c.rotate(Math.PI * 2 / petals);
      c.save();
      c.scale(layer ? 1.27 : .93, .85 + random() * .15);
      const g = c.createLinearGradient(0, -117, -10, -3);
      g.addColorStop(0, layer ? "#ffd4d6" : "#ffafcf");
      g.addColorStop(.24, "#fa6fa3");
      g.addColorStop(.66, layer ? "#a61856" : "#cf3076");
      g.addColorStop(1, "#510f2d");
      c.fillStyle = g;
      const petal = new Path2D("M0 0C-17 -32 -49 -94 -27 -110L-22 -107Q-13 -121 -4 -115L1 -119 5 -114Q24 -123 29 -106L34 -108C42 -68 14 -35 0 0");
      c.fill(petal);
      c.clip(petal);
      for (let j = 0; j < 46; j++) {
        const x = random() * 80 - 40;
        c.strokeStyle = j % 3 ? "#ffe5d644" : "#650d4157";
        c.lineWidth = random() * 3;
        c.stroke(new Path2D(`M0 -8Q${x * 1.16} -70 ${x} ${-51 - random() * 85}`));
      }
      c.restore();
    }
    c.restore();
  }
  c.save();
  c.translate(640, 0);
  paint(c, "M115 226Q132 182 114 90L123 94Q136 178 120 227Z", "#aa547a");
  for (const sign of [-1, 1]) {
    c.save();
    c.translate(118, sign < 0 ? 143 : 175);
    c.scale(sign, 1);
    paint(c, "M0 10Q16 -54 107 -61Q79 12 0 10Z", "#7d3463");
    paint(c, "M-2 14Q21 -29 107 -61Q49 -29 34 -11L73 -23 29 -6Z", "#cb7794");
    paint(c, "M38 -21L44 -41 45 -24 76 -47Z", "#ca6d96");
    c.restore();
  }
  paint(c, "M119 133Q80 108 70 60L110 103 110 67 134 99 170 62Q154 116 119 133Z", "#b25377");
  c.restore();
  c.translate(576, 64);
  for (let i = 0; i < 160; i++) {
    const a = i * 2.4, r = 51 * Math.sqrt(1 - i / 160);
    c.fillStyle = i % 5 === 0 ? "#ffae42" : i % 3 ? "#8b1438" : "#420f24";
    c.beginPath();
    c.arc(r * Math.cos(a), r * Math.sin(a), 3 + random() * 3.2, 0, Math.PI * 2);
    c.fill();
  }
}

function runner(c: Brush) {
  const cream = "#fff2cc", red = "#ff561a", violet = "#9160ff", black = "#241735";
  c.lineJoin = "round";
  c.lineCap = "round";
  paint(c, "M14 101Q8 80 27 23L52 22Q64 53 89 30L101 12 118 16C120 51 142 47 157 57Q215 51 208 95L179 118 24 118Z", red, black, 6);
  paint(c, "M30 43L46 51 19 90Z", "#ffba1e");
  paint(c, "M50 54L92 48 73 66 96 65 45 100 59 74 40 77Z", "#ffdc1b", black, 4);
  paint(c, "M138 93Q148 43 191 58Q214 65 207 90Z", cream, black, 5);
  paint(c, "M12 95C85 111 176 96 209 82L212 102C170 127 63 130 11 117Z", cream, black, 5);
  paint(c, "M18 105Q120 120 205 94Q135 126 18 105", black);
  for (let i = 0; i < 3; i++) {
    c.save();
    c.translate(i * 12, i * 7);
    paint(c, "M94 51L115 32Q125 28 122 38L101 58Q93 61 94 51", cream, black, 3.5);
    c.restore();
  }
  c.translate(224, 0);
  paint(c, "M126 107C91 132 -14 87 12 55Q18 47 43 57C-6 7 53 -12 97 41Q125 78 126 107Z", violet, black, 6);
  paint(c, "M103 89Q47 15 39 28Q29 42 103 89M95 99Q25 57 23 72Q24 87 95 99", "#5a389e");
  paint(c, "M111 108Q104 90 125 86Q146 93 141 109Q128 127 111 108", "#ffcf17", black, 5);
  c.translate(152, 0);
  paint(c, "M111 91C92 109 81 110 68 101Q48 118 39 95C-4 103 -1 60 26 60Q23 19 57 36C64 5 107 19 96 49L126 47 98 62 122 66 88 77Z", cream, black, 5);
  paint(c, "M24 70Q31 54 63 72Q28 65 34 85Z", "#ffa656");
}

const plates: [number, number, ((c: Brush) => void)?][] = [
  [512, 128, engraving],
  [640, 256, pincer],
  [640, 256, estate],
  [1, 1],
  [1536, 256, field],
  [1, 1],
  [880, 256, cosmos],
  [512, 128, runner],
];

export function printMap(index: number) {
  const [width, height, draw] = plates[index];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw?.(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas);
  texture.flipY = false;
  texture.premultiplyAlpha = true;
  texture.wrapS = RepeatWrapping;
  return texture;
}

export const zoetrope = `
  uniform sampler2D inkMap;

  const float revolution = 6.28318530718;

  mat2 twist(float a) {
    float x = cos(a), y = sin(a);
    return mat2(x, y, -y, x);
  }

  float die(float distanceToInk, float px) {
    return 1. - smoothstep(-.62 * px, .62 * px, distanceToInk);
  }

  vec3 layer(vec3 base, vec4 pigment) {
    return base * (1. - pigment.a) + pigment.rgb;
  }

  vec4 impression(vec2 q, vec4 rect, float footprint) {
    vec2 inset = vec2(clamp(.7 * footprint, 1., 8.));
    vec2 uv = (rect.xy + clamp(q, inset, rect.zw - inset)) / vec2(textureSize(inkMap, 0));
    vec4 ink = textureLod(inkMap, uv, clamp(log2(footprint), 0., 4.));
    vec2 b = min(q, rect.zw - q);
    return ink * die(-min(b.x,b.y), footprint);
  }

  vec2 panel(float u, float count, float advance) {
    float x = (fract(count * u + advance + .5) - .5) / count;
    return revolution * vec2(x, u - x);
  }

  float glimmer(vec2 q, float size, float px) {
    vec2 a = abs(q);
    float d = max(.81 * a.x, a.y) + 3.8 * min(a.x, a.y) - size;
    return die(d, px * 2.8);
  }

  vec3 signets(float u, float r, float phase, float px) {
    vec2 frame = panel(u, 10., phase / revolution);
    float t = phase * 3. + frame.y * 2.;
    vec2 q = vec2(frame.x * .75, .734 - r);
    q = twist(.23 * sin(t)) * q;
    float pitch = 1.32 * sin(t) * (.79 + .21 * abs(sin(t)));
    float h = sin(pitch), c = cos(pitch);
    float x = clamp(q.x / .179, -1., 1.);
    float z = sqrt(max(.00001, 1. - x * x));
    float side = abs(q.x) - .179;
    float y = q.y - h * z * .179;
    float rim = abs(y) - .046 * c;
    float aa = px * min(3., 1. + abs(h * x) / z);
    vec3 pearl = vec3(.78, .87, .99);
    float inside = max(side, abs(q.y + h * z * .152) - .046 * c);
    vec3 film = pearl * (.25 + .26 * bell(x * 2. + sin(t))) * die(inside, aa);
    vec2 bevel = vec2(q.x, (q.y + sign(h) * .046 * c) / max(.02, abs(h)));
    float lip = abs(length(bevel) - .165) - .014;
    film = mix(film, pearl * (.84 + .28 * cos(15. * x + phase * 4.)), die(lip, aa) * smoothstep(.015,.1,abs(h)));
    float s = .5 + .418 * asin(x) + .062 * sin(2. * t);
    vec2 glyph = vec2(clamp(s, .01, .99), y / (.099 * c) + .5);
    float stamp = textureLod(inkMap, glyph, max(0.,log2(px * 1250. / max(.34, c * z)))).r;
    float metal = .39 + .47 * bell((x + .42 * cos(t)) * 2.1) + .42 * bell((abs(x) - .77) * 10.);
    metal += .29 * bell((rim + .005) / (.003 + px));
    film = mix(film, pearl * metal * (1. - stamp * .79), die(max(rim, side), aa));
    vec2 flare = q - vec2(.133 * cos(t), h * z * .179 - .032 * c);
    film += glimmer(flare, .013 + .031 * pow(abs(cos(t)), 6.), px) * vec3(1.,.98,.83);
    vec2 chain = panel(u, 22., -2. * phase / revolution);
    vec2 link = vec2(.45 * chain.x, r - .449);
    float bend = chain.y * 5. + phase * 3.;
    float small = length(link * vec2(1.09, 1.67 + .57 * sin(bend)));
    float clasp = length(vec2((abs(link.x) - .064) * .45, link.y));
    float shine = .43 + .26 * cos(bend) + .23 * cos(61. * link.y);
    float silver = shine * die(abs(small - .053) - .009, px);
    return film + pearl * mix(silver, .88 - .23 * sin(bend), die(clasp - .009, px));
  }

  vec3 pincers(float u, float r, float phase, float px) {
    vec2 frame = panel(u, 7., phase / revolution);
    float t = phase * 4. - frame.y * 3.;
    float snap = .5 + .5 * sin(t);
    vec2 q = vec2(abs(frame.x) * .746, .68 - r + .032 * snap) * 528.;
    float dx = px * 528.;
    vec2 wing = twist(.21 - .46 * snap) * (q - vec2(39.,7.));
    wing.x /= .41 + .205 * snap;
    wing.y *= 1.13;
    vec3 ink = impression(wing + vec2(0., 123.), vec4(416.,0.,224.,256.), dx).rgb;
    ink = layer(ink, impression(q + vec2(128., 112.), vec4(0.,0.,256.,256.), dx));
    vec2 eye = q - vec2(56., -19. + snap * 11.);
    eye.y /= .72 - .56 * pow(snap, 7.);
    ink = layer(ink, impression(eye * vec2(-2.26, 1.) + vec2(18.,21.), vec4(256.,0.,160.,120.), dx * 2.5));
    vec2 tooth = panel(u, 21., -3. * phase / revolution);
    vec2 v = vec2(tooth.x * .45, r - .439 - .013 * sin(phase * 4. + tooth.y * 4.));
    float slash = max(abs(v.x - v.y * .57) - .017 + v.y * .19, abs(v.y) - .031);
    return ink + vec3(1., .06, .36) * die(slash, px);
  }

  vec3 tenements(float u, float r, float phase, float px) {
    float a = u * revolution;
    vec2 moon = vec2(.825 * panel(u, 1., .055 * cos(phase)).x, r - .786 - .024 * sin(phase * 2.));
    vec3 ivory = vec3(.99,.925,.78);
    vec3 sky = ivory * die(length(moon) - .132, px) * (.8 + .2 * noise2d(moon * 41.));
    vec2 coords = vec2(2. * u + phase / revolution, (.956 - r) / .545);
    float lod = max(0., log2(435. * px));
    vec4 print = textureLod(inkMap, coords, lod);
    float path = .59 + .25 * sin(4. * a - 2. * phase) + .069 * sin(a * 10. + phase * 5.);
    float lit = bell((coords.y - path) * 8.);
    float window = clamp((print.r - print.g * 1.15) * 1.4, 0., 1.);
    vec3 block = print.g * mix(vec3(.53,.51,.51), ivory, .5 + .5 * sin(a * 2. + phase));
    block += window * mix(vec3(.13,.11,.08), vec3(1.,.28,.04), lit);
    float pane = .5 + .5 * cos(coords.y * 119.);
    block += ivory * lit * window * pane * .63;
    return sky * (1. - print.a) + block;
  }

  vec3 quicksilver(float n, float t, float axis, float span) {
    float z = sqrt(max(.001, 1. - n * n));
    float a = 2.8 * n * z + .59 * sin(3. * t + axis) + .63 * n;
    float footprint = span * abs(2.8 * (1. - 2. * n * n) / max(.18, z) + .63);
    float softness = smoothstep(.042,.23,span);
    float contrast = 1. - smoothstep(.18,1.4,footprint);
    vec3 blue = vec3(.017,.12,.62);
    vec3 metal = mix(blue, vec3(.34,.81,1.), .53 + .46 * contrast * sin(a * 3.1));
    float shadow = smoothstep(-.5 - softness,.1 + softness,sin(a * 4.2 + t));
    metal *= mix(.69, .29 + .71 * shadow, contrast);
    float spread = inversesqrt(1. + 4. * footprint * footprint);
    float band = spread * bell((a - .28) * 4.8 * spread);
    float lip = bell((abs(n) - .90) * (17. - 10. * softness));
    metal += vec3(.96,.97,1.) * (band + .64 * lip) * (1. - .28 * softness);
    return metal + vec3(.37,.69,1.) * spread * bell((a + 1.18) * 8. * spread);
  }

  vec4 current(float r, float a, float t, float px) {
    float wave = .145 * sin(t) + .026 * sin(3. * a + t);
    float thickness = .079 + .034 * cos(3. * a - t);
    float slope = .86 * cos(t) + .26 * cos(3. * a + t);
    float d = (r - .673 - wave) * inversesqrt(1. + slope * slope);
    float n = clamp(d / thickness, -1., 1.);
    float mask = die(abs(d) - thickness, px);
    return vec4(quicksilver(n, a, slope + t, px / thickness) * mask, mask);
  }

  vec3 mercury(float u, float r, float phase, float px) {
    float a = revolution * u;
    float t = a * 4. + phase;
    vec4 under = current(r, a - phase, t, px);
    vec4 over = current(r, a + phase, t + .5 * revolution + .89 * sin(a * 2. - phase * 3.), px);
    vec3 ink = mix(layer(over.rgb, under), layer(under.rgb, over), smoothstep(-.18,.18,cos(t)));
    vec2 bubbles = panel(u, 17., -4. * phase / revolution);
    float bob = 3. * phase + 7. * bubbles.y;
    vec2 q = vec2(.7 * bubbles.x, r - .68 - .212 * sin(bob));
    float size = .034 + .019 * cos(bob * 2.);
    float d = length(q);
    vec3 bead = mix(vec3(.032,.16,.54), vec3(.63,.91,1.), smoothstep(.62,1.,d / size));
    bead += vec3(.44,.67,.91) * bell(length(q + size * .29) * 2.3 / size);
    ink = mix(ink, bead, die(d - size, px));
    return ink + glimmer(q + size * .5, .012 + .041 * pow(abs(cos(bob)), 8.), px);
  }

  vec3 pasture(float u, float r, float phase, float px) {
    float a = revolution * u;
    vec2 sun = vec2(.672 * panel(u, 1., .055 + .08 * sin(phase)).x, r - .669 - .078 * cos(phase * 2.));
    float horizon = .53 + .011 * sin(7. * a + phase);
    float streak = .96 + .04 * sin(371. * r + sin(a * 12.));
    vec3 ink = vec3(1.,.285,.085) * die(length(sun) - .176, px) * streak;
    vec2 cloud = panel(u, 5., phase / revolution);
    float ridge = .63 + .041 * sin(phase + cloud.y * 2.);
    vec2 veil = vec2(cloud.x, r - ridge);
    float haze = die(abs(veil.y) - .008 + .031 * abs(veil.x), px)
               + die(abs(veil.y + .018) - .004 + .014 * abs(veil.x - .059), px);
    ink = mix(ink, vec3(.96,.72,.44), .63 * haze);
    vec2 strip = vec2(u + phase / revolution, (.746 - r) * 1.64);
    vec4 land = textureLod(inkMap, strip, max(0., log2(428. * px)));
    ink = layer(ink, land * (1. - smoothstep(.56,.58,strip.y)));
    ink *= .77 + .23 * smoothstep(horizon - .015, horizon, r);
    vec2 flock = panel(u, 8., -2. * phase / revolution);
    float t = 4. * phase + flock.y * 3.;
    float scale = 517. + 51. * cos(flock.y * 3. - phase);
    vec2 q = vec2(.793 * flock.x, .74 - r + .039 * sin(t - 1.53)) * scale;
    float dx = px * scale;
    for (int i = 0; i < 2; i++) {
      float front = float(i);
      float flap = sin(t + .38 * front);
      vec2 wing = q - vec2(-7. - 16. * front, 3.);
      wing.x += 14. * (1. - front) - .31 * wing.y;
      wing.y /= (flap < 0. ? -1. : 1.) * max(.1, abs(flap));
      vec4 feather = impression(wing + vec2(76.,93.), vec4(206.,152.,106.,104.), dx);
      feather.rgb *= .59 + .41 * front;
      ink = layer(ink, feather * smoothstep(.0,.13,abs(flap)));
      if (i == 0) ink = layer(ink, impression(q + vec2(99.,34.), vec4(0.,152.,200.,65.), dx));
    }
    return ink;
  }

  vec3 overload(float u, float r, float phase, float px) {
    float a = u * revolution;
    float wave = 4. * a + phase * 3.;
    float bend = r - .673 + .038 * sin(wave);
    float fault = bell(bend * 13.);
    float grit = (noise2d(vec2(r * 235., seed)) - .5) * (1. - .82 * smoothstep(.003,.012,px));
    float slip = (noise2d(vec2(r * 26., seed)) - .5) * .92 + grit * .61;
    float warp = 1.28 * tanh(14. * bend) + fault * slip;
    float v = 22. * u + warp + 2. * phase / revolution + .31 * sin(wave + r * 9.);
    float width = .245 + .17 * sin(5. * a - phase * 2. + r * 10.);
    float bar = abs(fract(v) - .5) - width;
    float ink = die(bar, px * (7. + 31. * fault));
    float echo = die(abs(fract(v + .25) - .5) - .079, px * (8. + 25. * fault)) * fault;
    float ends = abs(bend * .45 + (r - .673) * .55) - .214 - .017 * cos(wave * 2.);
    vec3 stockInk = mix(vec3(1.,.207,.052), vec3(.79,.069,.036), .5 + .5 * sin(wave - r * 7.));
    vec3 pigment = mix(stockInk * ink, vec3(1.,.862,.64), echo * .94);
    return pigment * die(ends, px) * (1. + grit * .32);
  }

  vec3 blossoms(float u, float r, float phase, float px) {
    vec2 flower = panel(u, 9., phase / revolution);
    float t = phase * 2. + flower.y * 2.;
    float open = smoothstep(.025,.96,.5 + .5 * sin(t));
    float lean = .18 * cos(t - .8);
    vec2 q = vec2(.724 * flower.x, .69 - r + .02 * sin(t - 1.6)) * 531.;
    float dx = px * 531.;
    vec2 stem = twist(lean) * q;
    vec3 ink = impression(stem * 1.43 + vec2(118.,38.), vec4(640.,0.,240.,256.), dx * 1.43).rgb;
    vec2 axis = twist(lean + .18 * cos(t)) * q;
    float width = mix(.36 - .0015 * axis.y, 1., open);
    float height = mix(.57, 1., open);
    vec2 head = axis / vec2(max(.16,width), height);
    vec2 petal = twist(.58 * cos(t)) * head;
    ink = layer(ink, impression(petal + 128., vec4(0.,0.,256.,256.), dx / height));
    float fold = 1.77 - .55 * open;
    vec2 inside = twist(.52 * sin(t - .8)) * (head + vec2(0., 56. * (1. - open))) * fold;
    ink = layer(ink, impression(inside + 128., vec4(256.,0.,256.,256.), dx * fold));
    vec2 heart = twist(.42 * cos(t)) * (head + vec2(0.,56. * (1. - open)));
    vec4 core = impression(heart * 1.34 + 64., vec4(512.,0.,128.,128.), dx * 1.34);
    ink = layer(ink, core * smoothstep(.02,.58,open));
    vec2 pollen = panel(u, 33., -3. * phase / revolution);
    float air = 2. * phase + 13. * pollen.y;
    float size = .009 + .006 * sin(air * 2.);
    vec2 speck = vec2(pollen.x * r, r - .679 - .236 * cos(air));
    return ink + vec3(1., .61, .22) * die(length(speck) - size, px);
  }

  vec3 sneakers(float u, float r, float phase, float px) {
    vec2 shoe = panel(u, 7., -3. * phase / revolution);
    float t = phase * 4. + shoe.y * 2.;
    float jump = .5 + .5 * sin(t);
    vec2 q = vec2(.7 * shoe.x, .547 - r + .15 * jump) * 590.;
    float dx = px * 590.;
    float puff = .5 + .5 * sin(t - .67);
    vec2 dust = (q + vec2(118., -42. - 100. * jump)) * (1.18 + puff * 2.1);
    vec2 rush = panel(u, 7., phase / revolution);
    float line = r - .443 - .026 * cos(rush.x * 5.);
    float chalk = die(abs(line) - .009 + .027 * abs(rush.x), px);
    chalk += die(abs(line + .027) - .005 + .016 * abs(rush.x + .086), px);
    vec3 ink = vec3(.12,.89,.73) * chalk;
    vec4 cloud = impression(dust + 64., vec4(376.,0.,136.,128.), dx * 1.7);
    ink = layer(ink, cloud * (1. - smoothstep(.36,.89,puff)));
    q = twist(.49 * cos(t) - .19) * q;
    q.y /= .83 + .23 * smoothstep(.0,.21,jump);
    ink = layer(ink, impression(q + vec2(112.,71.), vec4(0.,0.,224.,128.), dx));
    vec2 wing = twist(.51 * sin(t * 2.) - .36) * (q + vec2(69.,31.));
    ink = layer(ink, impression(wing * 1.53 + vec2(125.,100.), vec4(224.,0.,152.,128.), 1.53 * dx));
    vec2 stars = panel(u, 14., phase * 3. / revolution);
    float beat = phase * 4. - stars.y * 5.;
    vec2 pos = vec2(stars.x * r, r - .692 - .208 * cos(beat));
    float star = glimmer(pos, .037 + .018 * sin(beat), px);
    return mix(ink, vec3(1.,.775,.066), star * (1. - smoothstep(.02,.24,length(ink))));
  }

  vec3 animatedPrint(vec3 color, vec2 p, float phase, float motionInk) {
    if (motionInk <= 0.) return color;
    float r = length(p);
    float radialStep = length(vec2(dFdx(r), dFdy(r)));
    vec2 tangent = vec2(-p.y, p.x) / r;
    float along = length(vec2(dot(tangent, dFdx(p)), dot(tangent, dFdy(p))));
    float px = max(.0001, max(radialStep, .9 * along));
    if (r <= .387 || r >= .95) return color;
    phase -= revolution * floor(phase / revolution + .5);
    float u = (atan(gl_FrontFacing ? p.x : -p.x, p.y) - phase) / revolution;
    vec3 ink;
    if (seed == 1.) ink = signets(u, r, phase, px);
    else if (seed == 2.) ink = pincers(u, r, phase, px);
    else if (seed == 3.) ink = tenements(u, r, phase, px);
    else if (seed == 4.) ink = mercury(u, r, phase, px);
    else if (seed == 5.) ink = pasture(u, r, phase, px);
    else if (seed == 6.) ink = overload(u, r, phase, px);
    else if (seed == 7.) ink = blossoms(u, r, phase, px);
    else ink = sneakers(u, r, phase, px);
    float mask = smoothstep(.387,.416,r) * (1. - smoothstep(.925,.95,r));
    float tooth = (noise2d(p * 264. + seed) - .5) * (1. - smoothstep(.002,.007,px));
    float groove = cos(857. * r) * (1. - smoothstep(.0018,.0052,radialStep));
    float density = .844 + .055 * tooth + .048 * groove + .042 * sin(154. * r);
    return color + (1. - .82 * color) * clamp(ink, 0., 1.) * (density * mask * motionInk);
  }
`;
