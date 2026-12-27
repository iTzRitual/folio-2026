export const vertex = `
precision highp float;
varying vec2 uv;
attribute vec2 pos;

void main() {
  uv = pos * vec2(.5, -.5) + .5;
  gl_Position = vec4(pos, 0., 1.);
}
`;

export const fragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D letters;
uniform vec4 upper;
uniform vec4 lower;
uniform vec2 size;
uniform vec2 pixels;
uniform vec3 time;

float stripe(float x, float center, float width, float feather) {
  return 1. - smoothstep(width-feather, width+feather, abs(x-center));
}

vec3 mirror(vec3 d, vec2 st, float t) {
  float wobble = .16*sin(t*.93+st.x*4.)+.19*cos(st.y*5.5+t*.34);
  float h = d.y-.19*d.x + wobble;
  float mid = smoothstep(-.43,.44,h);
  vec3 ice = vec3(.71,.84,1.);
  vec3 top = vec3(.72,.79,.9);
  vec3 low = vec3(.10,.125,.18);
  vec3 rear = mix(vec3(.095,.12,.17),vec3(.69,.725,.78),smoothstep(.15,.83, -d.y));
  vec3 rgb = mix(low,top,mid);
  rgb = mix(rear,rgb,smoothstep(-.47,-.02,d.z));
  float plane = h + .09*d.z;
  rgb = mix(rgb, vec3(.038,.044,.055), stripe(plane,-.023,.133,.035));
  rgb += ice*(.22*stripe(plane,.15,.046,.023)+.43*stripe(plane,.39,.17,.08));
  rgb += vec3(.68,.77,.94)*stripe(plane,-.245,.055,.033)*smoothstep(-.6,.01,d.z);
  rgb *= 1.-.55*stripe(plane,.65,.13,.09);
  float angle = t*.77 - st.y*1.83;
  float x = dot(d,vec3(cos(angle),.07,sin(angle)));
  float band = abs(d.x+.3*d.z-.16*sin(2.*st.x+t*.63));
  rgb *= 1.-.41*smoothstep(.71,.82,band);
  rgb += vec3(.61,.73,.96)*stripe(x,.49,.107,.04)*(.15+.65*smoothstep(-.25,.25,d.y));
  rgb += vec3(.99,.88,.79)*stripe(x,-.77,.091,.063)*(.76-.46*d.y);
  rgb += vec3(.37,.45,.53)*stripe(x,-.582,.016,.012);
  rgb += .34*ice*stripe(plane,-.81,.044,.022);
  return rgb;
}

float noise(vec2 p) {
  vec3 q = fract(vec3(p.xyx)*.1031);
  q += dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}

void main() {
  vec3 bg = mix(vec3(.1137255),vec3(.9137255), time.z);
  vec3 paper = mix(vec3(1.),vec3(.07843), time.z);
  float clock = time.y;
  float wave = uv.x + (uv.y-.5)*.11+.015*sin(uv.y*8.+clock);
  float dx = wave - (time.x*1.32-.16);
  float lens = 1.-smoothstep(.0,.093,abs(dx));
  float slope = dx*10.;
  vec2 pos = uv + lens * vec2(-.106*slope, .003+.019*sin(slope*4.+uv.y*1.35));
  vec2 px = pos*size;
  vec2 a = (px-upper.xy)/upper.zw;
  vec2 b = (px-lower.xy)/lower.zw;
  vec2 coord;
  float zoom;
  if (a.x>0. && a.x<1. && a.y>0. && a.y<1.) {
    coord = vec2(a.x, a.y*.53125);
    zoom = pixels.x/upper.z;
  } else if (b.x>0. && b.x<1. && b.y>0. && b.y<1.) {
    coord = vec2(b.x, .53125+b.y*.46875);
    zoom = pixels.x/lower.z;
  } else {
    gl_FragColor=vec4(bg,1.);
    return;
  }
  vec3 cell = texture2D(letters,coord).rgb;
  float d = (cell.b*255.-128.)/(43.*zoom);
  float alpha = smoothstep(-.66,.66,d);
  if (alpha<=.0001) {
    gl_FragColor=vec4(bg,1.);
    return;
  }
  vec2 n = (cell.rg*255.-128.)/127. * vec2(1.,-1.);
  float nz=sqrt(max(.002,1.-dot(n,n)));
  float strength=.82+.6*lens;
  vec3 N=normalize(vec3(n*strength,nz));
  vec3 V=normalize(vec3((.5-uv)*vec2(.54,-.54),1.));
  vec3 R=reflect(-V,N);
  R.x+=.052*cos(uv.x*9.+clock*1.3);
  R.y+=.083*sin(uv.y*8.+clock*.98)+.37*slope*lens;
  vec3 c=mirror(normalize(R),uv,clock);
  float rim=pow(clamp(1.-dot(V,N),0.,1.),2.);
  c=mix(c,vec3(.83,.91,1.),rim*.84);
  c+=vec3(.46,.51,.56)*exp(-d*d*.46);
  c+=vec3(.21,.41,.8)*lens;
  c+=.026*(noise(gl_FragCoord.xy)-.5);
  c=mix(c,mix(c*.83,vec3(.095,.12,.17),.64*exp(-d*d*.42)),time.z);
  float metal = smoothstep(-.044,.0,dx);
  c=mix(paper,c,metal);
  gl_FragColor = vec4(mix(bg,c,alpha),1.);
}
`;
