import { Vector2, type Texture } from "three";

export const waxTypes = ["black", "red", "yellow", "pink", "clear", "marble", "rose-fluid", "smoke-fluid", "picture"] as const;

export function stockNumber(name: string) {
  return waxTypes.findIndex(stock => stock === name);
}

export function waxUniforms(texture: Texture) {
  return {
    stock: { value: 0 },
    swirlMap: { value: texture },
    down: { value: new Vector2(0,-1) },
    drift: { value: 0 },
    bath: { value: 0 },
    variance: { value: 0 },
  };
}

export const recordSurface = `
  uniform float stock;
  uniform sampler2D swirlMap;
  uniform vec2 down;
  uniform float drift;
  uniform float bath;
  uniform float variance;

  float beadHash(vec2 xy) {
    vec3 n = fract(vec3(xy.xyx) * vec3(.1031, .11369, .13787));
    n += dot(n, n.yzx + 19.19);
    return fract((n.x+n.y)*n.z);
  }

  float cloud(vec2 pos) {
    vec2 i = floor(pos);
    vec2 f = fract(pos);
    f = f*f*(3.-2.*f);
    return mix(mix(beadHash(i),beadHash(i+vec2(1,0)),f.x),
               mix(beadHash(i+vec2(0,1)),beadHash(i+vec2(1,1)),f.x),f.y);
  }

  mat2 rotateBath(float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return mat2(c,s,-s,c);
  }

  vec3 suspension(vec2 pos, float r, float grain) {
    bool rose = stock < 6.5;
    vec2 g = down;
    vec2 flow = vec2(dot(pos,vec2(-g.y,g.x)), dot(pos,g));
    float pool = sin(bath*.57 + flow.x*2.7 + variance)*.045;
    float wave = .10*sin(flow.x*5.-bath*.83) + pool;
    float angle = drift * (.86 + .4*r) + wave;
    vec2 q = rotateBath(angle) * flow;
    q += .18*vec2(cloud(4.*q+bath*.09), cloud(4.*q-bath*.12));
    vec2 eddy = q*2.73 + vec2(variance*7.8, bath*.13);
    float broad = cloud(eddy);
    float band = cloud(eddy*2.52 + broad*3.6);
    float detail = cloud(eddy*6.9 + band*2.25 + vec2(.15*bath,0.));
    float stain = .72*broad + .25*band + .07*detail;
    float field = stain + (.15 + .18*(1.-abs(drift))) * flow.y + wave;
    float spread = max(.004,fwidth(field));
    float mass = smoothstep(.49-spread,.49+spread,field);
    float edge = exp(-60.*abs(field-.49));
    vec3 base = rose ? vec3(.255,.034,.079) : vec3(.104,.09,.133);
    vec3 milk = rose ? vec3(.99,.597,.555) : vec3(.83,.815,.874);
    vec3 body = mix(base, milk * (.73+.23*band+.16*detail), mass);
    body += (milk-base)*(.20*band + .12*cloud(23.*q+bath*.06)) - .084*edge;
    vec2 clusters = flow*9. + vec2(0.,-.7*bath) + vec2(wave,angle)*1.5;
    float bubble = beadHash(floor(clusters)+variance);
    vec2 uv = fract(clusters)-.5;
    float radius = .042 + .255*pow(bubble,4.);
    float d = length(uv) - radius;
    float aa = max(fwidth(d),.006);
    float pockets = (1.-smoothstep(-aa,aa,d)) * smoothstep(.67,.89,bubble);
    body = mix(body,mix(base,milk,1.-mass),pockets*(.65+.27*band));
    body += (1.-smoothstep(.0,.05,abs(d))) * pockets * (.12-.66*uv.y);
    float seal = smoothstep(.955,.969,r)+1.-smoothstep(.343,.367,r);
    return mix(body,base*.63,seal*.76) + grain;
  }

  vec4 resin(vec2 coord, float r, float grooves, float grain, float light, vec3 base) {
    float alpha = 1.;
    if (stock < .5) return vec4(base,1.);
    vec3 hue;
    if (stock > 7.5) {
      hue = texture2D(swirlMap,coord*.496+.5).rgb;
      hue *= .89+.06*grooves + grain;
    } else if (stock > 5.5) {
      hue = suspension(coord,r,grain);
      alpha = .967;
    } else if (stock > 4.5) {
      hue = texture2D(swirlMap,coord*.494+.5).rgb;
      hue *= .98 + .07*grooves + grain;
      alpha = .946;
    } else if (stock > 3.5) {
      float haze = cloud(coord*5.2 + vec2(variance,0.));
      float edge = smoothstep(.957,.995,r) + 1.-smoothstep(.34,.354,r);
      hue = vec3(.778,.853,.887) + .061*haze + grain;
      alpha = .24+.115*grooves+.42*edge+.41*light+.069*haze+1.35*grain;
    } else {
      hue = stock < 1.5 ? vec3(.905,.102,.049) : stock < 2.5 ? vec3(1.,.817,.057) : vec3(1.,.32,.585);
      float depth = .035*cloud(9.*coord+variance) + .019*cloud(22.*coord);
      hue *= .827 + depth + grain + .072*grooves + .042*smoothstep(.87,.968,r);
      alpha = stock > 2.5 ? .935 : .981;
    }
    return vec4(hue,clamp(alpha,.16,1.));
  }
`;
