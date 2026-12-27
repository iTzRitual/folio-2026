export const signalDefines = { PROJECT_SIGNAL: 1 };

export const projectSignal = `
#ifdef PROJECT_SIGNAL
  if (uSignal < 1.0) {
    float t = uSignal;
    float width = smoothstep(.015, .32, t);
    float open = smoothstep(.255, .76, t);
    float decay = 1.0 - smoothstep(.55, 1.0, t);
    vec2 p = vPreviewWin - .5;
    p.y -= .16 * (1.0 - open);
    float curve = .075 * open * (1.0 - open) * (1.0 - 4.0 * p.x * p.x);
    vec2 edge = abs(p) - vec2(.003 + width * .497, .002 + open * .498 + curve);
    vec2 px = max(fwidth(vPreviewWin), vec2(.0001));
    float border = max(edge.x / px.x, edge.y / px.y);
    float inside = 1.0 - smoothstep(-.8, .8, border);
    float halo = exp(-abs(border) * .075);
    float beam = exp(-abs(border) * .55);
    float peak = (1.0 - smoothstep(0.0, .036, abs(edge.x))) * (1.0 - open);
    float grain = cos(gl_FragCoord.y * 2.0944 + t * 9.0);
    float scan = exp(-abs(p.y - .54 + smoothstep(.37, .98, t) * 1.1) * 24.0);
    vec3 phosphor = mix(uSignalInk, uFilmTint, smoothstep(.2, .72, t));
    float amplitude = smoothstep(0.0, .07, t) * decay;
    vec3 white = mix(phosphor, vec3(1.0), .76);
    vec3 surface = outgoingLight * (1.0 + grain * .3 * decay);
    surface += (scan * .28 + .04) * decay * white;
    float edgeLight = (halo * .61 + beam + peak * halo) * amplitude;
    float coverage = diffuseColor.a * mix(inside, 1.0, 1.0 - decay);
    float flare = min(1.0, edgeLight) * filmVisibility();
    outgoingLight = surface * inside + mix(phosphor, white, beam) * edgeLight;
    diffuseColor.a = max(coverage, flare);
  }
#endif
`;
