const grain = `
float grit(float k) {
  vec3 p = fract(vec3(k) * vec3(.1031, .11369, .13787));
  p += dot(p,p.yzx+19.19);
  return fract((p.x+p.y)*p.z);
}

float fibre(float h) {
  float i = floor(h);
  float q = fract(h);
  return mix(grit(i),grit(i+1.),q*q*(3.-2.*q))-.5;
}
`;

const tear = `
float framing(float t, vec2 span) {
  float pull = smoothstep(.526,.629,t);
  float kick = smoothstep(.695,.773,t);
  return .835 - .07 * pull + .246 * kick - .011 * smoothstep(.786,.967,t);
}

vec3 paperCut(vec2 uv, vec2 stage, vec2 pos, vec2 span, vec3 base, float reach, float t) {
  if (t <= .57) return vec3(0.);
  if (t >= .93) return base;
  vec2 metric = uSize / uSize.y;
  vec2 p = pos * 2. / metric;
  float luminance = sqrt(dot(base,vec3(.2126,.7152,.0722)));
  float tearY = p.y * 1.63 + p.x * .27;
  float tooth = fibre(tearY * 4.1) * .245 + fibre(tearY * 18.) * .16;
  tooth += fibre(tearY * 59.) * .065 + fibre(tearY * 143.) * .046;
  tooth += (grit(floor(tearY * 270.)) - .5) * .058;
  float track = abs(p.x * .88 - p.y * .31 + .15) + abs(p.y + p.x * .18) * .59;
  float d = track + tooth - .32 * luminance + .17 * fibre(p.x * 5.7 - p.y * 2.2);
  float flick = smoothstep(.579,.608,t) * (1. - smoothstep(.614,.669,t));
  float open = smoothstep(.666,.742,t);
  float cross = smoothstep(.754,.823,t);
  float finish = smoothstep(.817,.903,t);
  float width = .35 * flick + .68 * open + .57 * cross + 1.14 * finish;
  float gate = max(flick, smoothstep(.666,.704,t));
  float line = d - width;
  float fresh = band(line,.095) * gate;
  float ripple = fresh + .33 * flick;
  float wobble = .22 * band(t-.721,.04) + .25 * band(t-.79,.037);
  float drag = (grit(floor(tearY * 43.)) - .5) * .068 + .012 * tooth;
  vec2 tangent = vec2(1.,-.178) / metric;
  vec2 slip = tangent * (drag + .022 * sign(p.x * .88 - p.y * .31)) * ripple;
  vec3 coat = photograph(stage - slip, tangent * (.0037 * ripple + .0007 * wobble));
  vec3 ghost = texture2D(uRoom,cameraUV(stage - slip * 1.8 + tangent * (.024 * flick + wobble * .21))).rgb;
  vec3 tint = mix(vec3(.29,.64,1.),vec3(1.,.51,.24),smoothstep(.0,.4,p.x - p.y));
  float relief = max(.0,dot(ghost-base,vec3(.27,.65,.08)));
  float mark = 1. - smoothstep(-.008,.009,line);
  float front = band(line,.012) + .21 * band(line,.052);
  float after = band(line-.078,.008) * smoothstep(-.03,.12,tooth);
  vec3 edge = tint * (front + after) * (.145 + .36 * luminance) * gate;
  vec3 dye = coat * (1. + fresh * 1.2 + flick * 1.52);
  dye += tint * relief * (1.98 * flick + 2.4 * wobble);
  vec3 outColor = dye * mark * gate + edge;
  return mix(outColor, base, smoothstep(.898,.93,t));
}
`;

const eject = `
float framing(float t, vec2 span) {
  float pull = smoothstep(.535,.663,t);
  float release = smoothstep(.69,.831,t);
  return .835 - .16 * pull + .36 * release - .035 * smoothstep(.838,.975,t);
}

vec3 paperCut(vec2 uv, vec2 stage, vec2 pos, vec2 span, vec3 base, float reach, float t) {
  if (t <= .638) return vec3(0.);
  if (t >= .928) return base;
  vec2 metric = uSize / uSize.y;
  vec2 p = 2. * pos / metric;
  float x = dot(p,vec2(.986,-.255));
  float y = dot(p,vec2(.19,.85));
  float angle = atan(y,x + .00001);
  float lift = smoothstep(.64,.713,t);
  float flight = smoothstep(.699,.817,t);
  float land = smoothstep(.818,.898,t);
  float kick = sin(3.141593 * flight);
  float stripe = angle / 6.283185 + .5;
  float stepOut = .37 * fibre(9. * stripe) + .09 * fibre(29. * stripe);
  stepOut += .065 * (grit(floor(93. * stripe)) - .5);
  float radii = length(vec2(x*.85,y));
  float flank = abs(y + .13 * x) * .24 - .21 * x;
  float noise = .062 * (grit(floor(uv.y * 137.)) - .5);
  float line = radii + flank + stepOut * smoothstep(.17,.61,radii) + noise;
  float impact = .24 * lift + 1.12 * flight + .91 * land;
  float newArea = smoothstep(.64,.72,t);
  float exposed = (1. - smoothstep(impact-.024,impact+.024,line)) * newArea;
  float skid = band(line-impact,.135) * newArea;
  float speed = (.5 * skid + .84 * kick) * (1. - smoothstep(.817,.89,t));
  vec2 smear = pos / metric * (.13 * speed + .095 * skid);
  vec3 glow = texture2D(uRoom, cameraUV(stage - smear)).rgb;
  vec3 trail = texture2D(uRoom, cameraUV(stage - smear * .51)).rgb;
  vec3 streak = vec3(glow.r,trail.g,base.b);
  vec3 bright = vec3(.21,.57,.99) * (band(line-impact,.014) + .17 * skid);
  vec3 plate = mix(base, max(trail,streak),min(.68,speed));
  float luma = dot(plate,vec3(.2126,.7152,.0722));
  vec3 emission = bright * (.053 + sqrt(luma)*.58) * newArea;
  return plate * exposed * (1. + .8 * skid + .38 * kick) + emission;
}
`;

const recoil = `
uniform sampler2D uWallpaper;
uniform vec2 uRepeat;

float framing(float t, vec2 span) {
  float closeup = clamp(min(span.x, span.y) * .85,.082,.39);
  float zoom = mix(.835, closeup, smoothstep(.481,.639,t));
  float whip = smoothstep(.669,.756,t);
  float snap = smoothstep(.775,.857,t);
  float settle = smoothstep(.849,.975,t);
  return mix(zoom,.543,whip) + .51 * snap - .053 * settle;
}

vec3 paperCut(vec2 uv, vec2 stage, vec2 pos, vec2 span, vec3 base, float reach, float t) {
  if (t <= .621) return vec3(0.);
  if (t >= .936) return base;
  vec2 metric = uSize / uSize.y;
  float pull = band(t-.717,.037);
  float snap = band(t-.81,.038);
  float shift = pull + .83 * snap;
  float room = smoothstep(.65,.695,t);
  float ghost = smoothstep(.62,.67,t) * (1. - smoothstep(.731,.779,t));
  vec2 source = displayCenter();
  vec2 dir = stage - source;
  float tilt = .071 * pull - .045 * snap;
  vec2 axis = dir + vec2(dir.y,-dir.x) * tilt;
  vec3 echo = photograph(source + axis * (1. - shift * .047), -dir * .019 * shift);
  vec3 drag = texture2D(uRoom,cameraUV(source + axis * (1. - shift * .135))).rgb;
  vec3 color = mix(base, .69 * echo + .31 * drag, shift * .54);
  float strip = band(reach-.557,.058) * ghost;
  color += vec3(.092,.161,.23) * strip;
  color += vec3(.21,.42,.55) * shift * max(vec3(0.),drag-base);
  return color * room;
}
`;

export const montage = { tear: grain + tear, eject: grain + eject, recoil };
