export const focus = `
varying vec2 vUv;
uniform highp sampler2D inputBuffer;
uniform vec3 uLens;
uniform float uOpening;

vec3 resolve() {
  vec4 point = texture2D(inputBuffer, vUv);
  if (uOpening >= .96 || (uOpening < .11 && point.a < .002)) return point.rgb;
  vec2 resolution = vec2(textureSize(inputBuffer, 0));
  vec2 px = 1. / resolution;
  if (uOpening < .11) {
    vec2 h = px * vec2(.44, .14);
    vec2 v = px * vec2(-.14, .44);
    vec3 wide = texture2D(inputBuffer,vUv + h).rgb + texture2D(inputBuffer,vUv - h).rgb;
    vec3 tall = texture2D(inputBuffer,vUv + v).rgb + texture2D(inputBuffer,vUv - v).rgb;
    return .2 * (point.rgb + wide + tall);
  }
  float full = max(3., min(11., resolution.y * .009));
  vec2 ring = px * full * .49;
  vec4 nw = texture2D(inputBuffer, vUv + ring);
  vec4 ne = texture2D(inputBuffer, vUv + vec2(-ring.x,ring.y));
  vec4 sw = texture2D(inputBuffer, vUv + vec2(ring.x,-ring.y));
  vec4 se = texture2D(inputBuffer, vUv - ring);
  float nearEdge = max(max(nw.a,ne.a),max(sw.a,se.a));
  float blur = max(point.a,nearEdge * smoothstep(.27,.58,nearEdge));
  if (blur < .002) return point.rgb;
  vec2 axis = normalize((vUv - uLens.xy) * resolution + vec2(.01));
  vec2 across = vec2(-axis.y, axis.x);
  float radius = max(.58, full * blur);
  float stretch = smoothstep(.04,.65,blur);
  vec3 light = point.rgb;
  float weight = 1.;
  vec2 spoke = vec2(0.,1.);
  for (int i = 0; i < 12; ++i) {
    float distance = sqrt((float(i)+.5)/12.);
    spoke = mat2(-.73737,.67549,-.67549,-.73737) * spoke;
    vec2 shift = axis * spoke.y * (1. + stretch * .48) + across * spoke.x;
    vec4 tap = texture2D(inputBuffer, vUv + shift * px * radius * distance);
    float w = mix(1., smoothstep(.0,.18,tap.a - blur * (distance - .29)),stretch);
    w = mix(w,1.,smoothstep(.26,.65,point.a));
    light += tap.rgb * w;
    weight += w;
  }
  return mix(point.rgb,light / weight,.71 + .29 * stretch);
}

void main() {
  gl_FragColor = vec4(resolve(),1.);
  #include <colorspace_fragment>
}
`;
