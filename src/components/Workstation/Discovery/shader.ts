export const vertexShader = `
  attribute vec4 box, pick;
  attribute vec4 mark;
  attribute vec2 signal;
  uniform vec2 screen;
  uniform vec4 settings;
  varying vec2 pixel;
  varying vec4 bounds, channel;
  varying vec4 marker;
  varying vec2 cue;
  void main() {
    bounds = box;
    marker = mark;
    cue = signal;
    channel = pick;
    pixel = settings.x > 0.
      ? box.xy + .5 * box.zw + position.xy * (.5 * box.zw + settings.w)
      : mark.xy + position.xy * settings.y * settings.z;
    gl_Position = vec4(pixel / screen * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
  }
`;

export const fragmentShader = `
  uniform sampler2D maskMap;
  uniform vec2 screen, source;
  uniform vec4 settings;
  uniform float radius;
  varying vec2 pixel;
  varying vec4 bounds, channel;
  varying vec4 marker;
  varying vec2 cue;

  vec2 texel;
  vec2 uv;
  float inner;
  float edges;
  float bloom;
  float nearKey;
  float hot;
  float intro;
  float markSize;
  vec2 st;

  const vec3 frost = vec3(.79,.92,1.);
  const vec3 cold = vec3(.24,.79,1.);
  const vec3 blue = vec3(.34,.45,1.);
  const vec3 pearl = vec3(1.,.98,.93);

  float sat(float a) { return clamp(a,0.,1.); }
  float gauss(float a) { return exp2(-1.4427*a*a); }
  float sdBox(vec2 p, vec2 dim) {
    vec2 d = abs(p) - dim;
    return min(max(d.x,d.y),0.) + length(max(d,0.));
  }
  float lineAt(float d) { return 1. - smoothstep(-.55,.55,d); }
  float mask(vec2 d) {
    vec4 dye = texture2D(maskMap,uv+d*texel);
    if (channel.g > .5) {
      float panel = min(dye.r, dye.g);
      return channel.r > .5 ? panel : dye.g - panel;
    }
    return dot(dye,channel);
  }
  vec4 cardinal(float r) {
    return vec4(mask(vec2(-r,0.)),mask(vec2(r,0.)),mask(vec2(0.,-r)),mask(vec2(0.,r)));
  }
  vec4 diagonal(float r) {
    vec2 a = vec2(r, -r) * .707107;
    return vec4(mask(a.xx),mask(a.xy),mask(a.yx),mask(a.yy));
  }
  void silhouette() {
    float wide = .96;
    vec4 one = cardinal(wide);
    vec4 two = diagonal(wide);
    vec4 a = min(one,two);
    vec4 b = max(one,two);
    float lo = min(min(a.x,a.y),min(a.z,a.w));
    float hi = max(max(b.x,b.y),max(b.z,b.w));
    edges = smoothstep(.015,1.,hi-lo);
    vec4 g = abs(cardinal(2.5) - inner) + abs(diagonal(3.9) - inner);
    g += (.58 * abs(cardinal(6.7) - inner) + .36 * abs(diagonal(8.7) - inner));
    bloom = sat(dot(g,vec4(.155)));
  }
  vec4 layer(vec4 backdrop, vec3 color, float a) {
    a = sat(a);
    float outA = a + backdrop.a*(1.-a);
    return vec4((color*a + backdrop.rgb*backdrop.a*(1.-a)) / max(.0001,outA),outA);
  }
  vec3 spectrum(float x){
    return mix(mix(vec3(.99,.48,.33),pearl,smoothstep(-1.,-.12,x)),
      mix(cold,vec3(.39,.31,1.),smoothstep(.2,.94,x)),smoothstep(.04,.44,x));
  }
  vec4 bracket(){
    vec2 p = (pixel - marker.xy) / markSize;
    float open = nearKey * .68 + hot * .32;
    float reach = 10.5 + open * 3. + (1.-intro)*4.5;
    float w = .82;
    vec2 a = abs(p);
    float bars = min(sdBox(a-vec2(reach,0.), vec2(w,6.6)),
                     sdBox(a-vec2(reach-1.6,6.), vec2(2.45,w)));
    float plus = min(sdBox(p,vec2(w,4.1)),sdBox(p,vec2(4.1,w)));
    float arrow = min(sdBox(p-vec2(.12,-3.45),vec2(3.92,.76)),sdBox(p-vec2(3.34,-.06),vec2(.76,3.98)));
    arrow = min(arrow,sdBox(vec2(p.x-p.y,p.x+p.y)*.7071,vec2(5.2,.73)));
    float shape = min(mix(plus,arrow,smoothstep(.04,.67,open)),bars);
    float tile = sdBox(p,vec2(reach+1.85,8.5))-1.6;
    float ink = hot + .6*nearKey;
    float plate = lineAt(tile);
    vec4 r = vec4(vec3(.008,.015,.04),(.24*gauss(max(tile,0.)*.29)+.54*plate));
    r = layer(r, mix(frost,vec3(1.),.5),plate*sat(ink-.13));
    r = layer(r, mix(vec3(marker.w),vec3(.023,.039,.08),smoothstep(.35,.91,ink)), lineAt(shape));
    r.a *= intro * (1.-hot*.80);
    return r;
  }
  vec4 pulse(){
    float distanceToScreen = length(pixel-source);
    float pos = distanceToScreen / min(screen.x, screen.y) - radius;
    float path = gauss(pos*10.4);
    float spread = gauss((pos+.119)*4.7);
    float carrier = .5+.5*cos(pixel.y*2.15);
    float edgeLight = .7*path + .31*spread;
    vec4 r = vec4(0.);
    if (edgeLight > .008) {
      silhouette();
      vec3 glass = mix(blue,cold,.72+.26*cos(st.x*4.+st.y*2.));
      vec3 split = mix(glass,spectrum(pos*16.),path);
      r = layer(r,split,bloom*edgeLight*.59);
      r = layer(r,split,(.045+.15*carrier)*inner*(spread+path));
      r = layer(r,mix(frost,pearl,path),edges*edgeLight);
    }
    r.a *= smoothstep(-.38,-.22,pos);
    return r;
  }

  void main(){
    vec4 col = vec4(0.);
    if(settings.x > 0.) {
      uv = vec2(pixel.x / screen.x, 1. - pixel.y / screen.y);
      texel = vec2(1.,-1.) / screen;
      st = (pixel - bounds.xy) / max(vec2(1.),bounds.zw);
      inner = mask(vec2(0.));
      col = pulse();
    }
    markSize = settings.z;
    if (marker.z > 0. && all(lessThan(abs(pixel-marker.xy),vec2(settings.y*markSize)))) {
      intro = marker.z;
      hot = cue.x;
      nearKey = cue.y;
      vec4 badge = bracket();
      col = layer(col,badge.rgb,badge.a);
    }
    gl_FragColor = col;
  }
`;
