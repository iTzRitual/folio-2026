import { RAIL } from "@/config/studyRail";

const B = RAIL.tide;

export const tideSurface = `
vec3 tideSurface(vec2 p, vec3 lane, out vec4 slope){
  float t = uOffset + p.x / lane.x;
  float travel = abs(uSpeed);
  float pull = uAim.x * ${B.drift} - uSpeed * .09;
  float d = t - pull;
  float neck = exp(-${B.weight} * d*d);
  float slant = uSpeed * ${B.tilt} + uAim.y * ${B.view};
  vec2 shoulder = vec2(d - slant, d + slant);
  vec2 contour = exp(-${B.weight} * shoulder * shoulder);
  float pressure = ${B.neck} + travel * lane.y;
  vec2 profile = .505 - .5 * pressure * contour;
  float height = profile.x + profile.y;
  float y = mix(-profile.x, profile.y, p.y + .5);
  float glass = smoothstep(.14,.81,abs(t));
  float x = t * (1. - .052 * travel);
  float swipe = cos(3.141593 * p.y);
  x += ((swipe - .42) * uSpeed - p.y * (slant * 4.3 + .32*uAim.x)) * lane.z * (.65 + .35*neck);
  x -= d * (.067 + .185 * travel) * neck;
  slope = vec4(t, p.y, glass, neck);
  return vec3(x * lane.x, y, height);
}
`;
