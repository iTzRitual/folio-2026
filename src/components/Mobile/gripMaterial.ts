import * as THREE from "three";

export function gripMaterial() {
  return new THREE.ShaderMaterial({
    vertexColors: true,
    toneMapped: false,
    vertexShader: `
      #include <morphtarget_pars_vertex>
      varying vec3 vNormal, vTint, vEye;
      void main(){
        #include <beginnormal_vertex>
        #include <morphnormal_vertex>
        #include <begin_vertex>
        #include <morphtarget_vertex>
        vec4 mv = modelViewMatrix * vec4(transformed,1.);
        vNormal=normalMatrix*objectNormal;
        vEye=-mv.xyz;
        vTint=color.rgb;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      varying vec3 vNormal, vTint, vEye;
      void main(){
        vec3 n=normalize(vNormal);
        vec3 eye=normalize(vEye);
        vec3 key=normalize(vec3(-.72,.87,.72));
        vec3 rim=normalize(vec3(.74,.52,-.65));
        float scatter=clamp(.65*dot(key,n)+.37,0.,1.);
        float fill=max(dot(rim,n),0.);
        float bounce=max(dot(n,vec3(-.73,-.51,-.45)),0.);
        float shine=pow(max(0.,dot(n,normalize(key+eye))),19.);
        vec3 color=vTint*(vec3(.39,.30,.32) + scatter*vec3(.88,.9,.95)
            + fill*vec3(.94,1.12,1.42) + bounce*vec3(.81,.48,.23));
        color+=shine*.022;
        color+=pow(1.-clamp(dot(n,eye),0.,1.),3.)*vec3(.065,.037,.019);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });
}
