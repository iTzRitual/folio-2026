import { RAIL } from "@/config/studyRail";
import { common } from "./arc";

const B = RAIL.tide;

export const tideVertex = common + `
void main(){
  vec2 p = position.xy * uPlate.zw + uPlate.xy;
  float t = uOffset + p.x / uLane.x;
  float travel = abs(uSpeed);
  float pull = uAim.x * ${B.drift} - uSpeed * .09;
  float d = t - pull;
  float neck = exp(-${B.weight} * d*d);
  float slant = uSpeed * ${B.tilt} + uAim.y * ${B.view};
  vec2 shoulder = vec2(d - slant, d + slant);
  vec2 contour = exp(-${B.weight} * shoulder * shoulder);
  float pressure = ${B.neck} + travel * uLane.y;
  vec2 profile = .505 - .5 * pressure * contour;
  float height = profile.x + profile.y;
  float y = mix(-profile.x, profile.y, p.y + .5);
  float glass = smoothstep(.14,.81,abs(t));
  float x = t * (1. - .052 * travel);
  float swipe = cos(3.141593 * p.y);
  x += ((swipe - .42) * uSpeed - p.y * (slant * 4.3 + .32*uAim.x)) * uLane.z * (.65 + .35*neck);
  x -= d * (.067 + .185 * travel) * neck;
  vec4 world = modelMatrix * vec4(x * uLane.x, y, 0., 1.);
  vec4 eye = viewMatrix * world;
  gl_Position = projectionMatrix * vec4(eye.xyz / height, 1.);
  vHeight = world.y;
  vScreen = .5 + .5 * gl_Position.xy / gl_Position.w;
  vUV = uv;
  vArc = vec4(t, p.y, glass, neck);
}
`;
