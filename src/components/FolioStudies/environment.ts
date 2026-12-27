export const radiance = `
vec3 environment(vec3 r) {
  vec2 uv = vec2(atan(r.z, r.x) * .159155 + .5, asin(clamp(r.y, -1., 1.)) * .31831 + .5);
  vec3 radiance = texture2D(uEnvironment, uv).rgb;
  return radiance / (.42 + radiance);
}
`;
