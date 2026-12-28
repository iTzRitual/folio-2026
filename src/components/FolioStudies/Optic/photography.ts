export const filmSample = `vec3 frame(sampler2D source, sampler2D poster, float video, vec2 st, vec2 split, vec2 pixel) {
  st = mix(clamp(st, 0., 1.), 1. - abs(1. - abs(st)), 4. * uChange * (1. - uChange));
  vec3 rgb;
  if (video > 0.) {
    vec2 a = pixel * vec2(.375, .125);
    vec2 b = pixel * vec2(-.125, .375);
    rgb = .25 * (texture2D(source, st + a).rgb + texture2D(source, st - a).rgb
               + texture2D(source, st + b).rgb + texture2D(source, st - b).rgb);
  } else {
    rgb = texture2D(source, st).rgb;
  }
  float dispersion = smoothstep(.0005, .0032, length(split));
  if (dispersion > 0.) {
    rgb.r = mix(rgb.r, texture2D(source, st + split).r, dispersion);
    rgb.b = mix(rgb.b, texture2D(source, st - split).b, dispersion);
  }
  if (video == 0.) return sRGBTransferOETF(vec4(rgb, 1.)).rgb;
  if (video == 1.) return rgb;
  return mix(sRGBTransferOETF(texture2D(poster, st)).rgb, rgb, smoothstep(0., 1., video));
}`;
