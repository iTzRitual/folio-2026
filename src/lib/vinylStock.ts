import { Vector2, type Texture } from "three";
import { CONFIG } from "@/config/constants";

const { INNER, OUTER, SECTORS, RINGS } = CONFIG.workstation.VINYL.LIQUID;

export const waxTypes = ["black", "red", "yellow", "pink", "clear", "marble", "rose-fluid", "smoke-fluid", "picture"] as const;

export function stockNumber(name: string) {
  return waxTypes.findIndex(stock => stock === name);
}

export function waxUniforms(texture: Texture) {
  return {
    stock: { value: 0 },
    swirlMap: { value: texture },
    liquidPose: { value: new Vector2(1,0) },
    variance: { value: 0 },
  };
}

export const recordSurface = `
  uniform float stock;
  uniform sampler2D swirlMap;
  uniform vec2 liquidPose;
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

  vec2 sampleMixture(vec2 st) {
    vec2 grid = vec2(${SECTORS}.,${RINGS}.);
    vec2 cell = st * grid - .5;
    vec2 f = fract(cell);
    vec2 a = 1. - f;
    vec2 w0 = a*a*a / 6.;
    vec2 w1 = (4. - 6.*f*f + 3.*f*f*f) / 6.;
    vec2 w3 = f*f*f / 6.;
    vec2 h = w0+w1;
    vec2 base = floor(cell) + .5;
    vec2 lower = (base - w0/h) / grid;
    vec2 upper = (base + 1. + w3/(1.-h)) / grid;
    vec2 lo = mix(texture2D(swirlMap,vec2(upper.x,lower.y)).rg, texture2D(swirlMap,lower).rg,h.x);
    vec2 hi = mix(texture2D(swirlMap,upper).rg,texture2D(swirlMap,vec2(lower.x,upper.y)).rg,h.x);
    return mix(hi,lo,h.y);
  }

  vec4 suspension(vec2 pos, float r, float grain, float grooves, float light) {
    bool rose = stock < 6.5;
    float c = cos(liquidPose.y), s = sin(liquidPose.y);
    vec2 p = mat2(c,s,-s,c) * vec2(pos.x * liquidPose.x,pos.y);
    vec2 f = p + (rose ? vec2(5.2,.7) : vec2(.5,8.9));
    vec2 bends = vec2(cloud(9.*f),cloud(11.*f + 4.1)) - .5;
    float film = cloud(28.*f + 3.*bends);
    vec2 uv = p + bends * .019 + (film-.5) * .003;
    float radius = max(.01,length(uv));
    float angle = atan(uv.y,uv.x) * .15915494309 + .5;
    float depth = log(radius / ${INNER}) * ${1 / Math.log(OUTER / INNER)};
    vec2 flow = sampleMixture(vec2(angle,depth));
    float wash = flow.g - flow.r;
    float residual = smoothstep(.05,.46,abs(wash));
    float haze = cloud(f*6.1 + bends*1.6 + wash);
    float island = cloud(f*16.8 + bends*2.7 + haze);
    float grit = cloud(f*59. + vec2(island,film));
    float ripple = (haze-.5)*.21 + (film-.5)*.046 + (grit-.5)*.016;
    float surface = flow.r - .5 + ripple + wash*(.22 + .37*island);
    float pockets = cloud(f*34.7 + 4.1*bends + vec2(film,island));
    float drops = smoothstep(.74,.97,island*.75 + pockets*.38 + .13*haze);
    surface += (flow.g - .5) * drops * .78;
    float foam = smoothstep(.71,.95,pockets + .2*(grit-.5)) * (residual + .32*drops);
    surface += foam * .35;
    float width = max(.006,.61*fwidth(surface));
    float pigment = smoothstep(-width-.028,width+.028,surface);
    float meniscus = 1.-smoothstep(.0,.052+width,abs(surface));
    float trail = clamp(.48*flow.g + .29*haze + .17*film + .06*grit,0.,1.);
    vec3 clear = rose ? vec3(.98,.394,.30) : vec3(.635,.635,.707);
    vec3 tint = rose ? vec3(.755,.065,.088) : vec3(.27,.247,.32);
    vec3 oil = rose ? vec3(.32,.008,.036) : vec3(.034,.026,.067);
    float stain = clamp(trail*.76 + .31*residual + .33*drops + foam*.38,0.,1.);
    vec3 lens = mix(clear,tint,stain);
    vec3 body = mix(lens,mix(tint,oil,clamp(.17+.86*trail,0.,1.)),pigment);
    float shine = .46 * max(0.,-.12+.64*film+.41*island);
    body += meniscus * (shine - .26*pigment) + .047 * residual * (grit-.5) + .15*foam*(pigment-.39);
    float bead = smoothstep(.958,.97,r) + 1.-smoothstep(.347,.363,r);
    body = mix(body,mix(tint,clear,.24),.83*bead);
    body *= .91 + .095*grooves;
    float opacity = mix(.79 + .17*stain,.979,pigment);
    opacity += .14*light + .2*bead + .09*meniscus;
    return vec4(clamp(body + grain,0.,1.),clamp(opacity,0.,1.));
  }

  vec4 resin(vec2 coord, float r, float grooves, float grain, float light, vec3 base) {
    float alpha = 1.;
    if (stock < .5) return vec4(base,1.);
    vec3 hue;
    if (stock > 7.5) {
      hue = texture2D(swirlMap,coord*.496+.5).rgb;
      hue *= .89+.06*grooves + grain;
    } else if (stock > 5.5) {
      return suspension(coord,r,grain,grooves,light);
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
