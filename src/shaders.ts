import * as THREE from 'three'

export const shared = {
  uTime: { value: 0 },
  uBall: { value: new THREE.Vector3(0, -999, 0) },
  uSee: { value: 0 },
}

export const SUN_DIR = new THREE.Vector3(-0.8, 0.5, 0.28).normalize()
export const SUN = new THREE.Color(1.0, 0.76, 0.47)

const NOISE = /* glsl */ `
float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
`

interface Opts {
  /** Dither away anything that hides the ball from the camera. */
  see?: boolean
  /** Wind sway: 'leaf' moves with height, 'grass' uses the root-to-tip vertex colour. */
  wind?: 'leaf' | 'grass'
  /** Light comes from the Cycles bake, so skip the live ambient. */
  baked?: boolean
}

export function patch(mat: THREE.Material, o: Opts) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared)
    s.vertexShader = s.vertexShader.replace(
      '#include <common>',
      `#include <common>
      uniform float uTime; varying vec3 vW;`,
    )
    if (o.wind) {
      s.vertexShader = s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        { vec3 ip = vec3(0.);
          #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
          #endif
          float ph = ip.x * .35 + ip.z * .3;
          ${
            o.wind === 'grass'
              ? `float k = color.r * color.r; transformed.x += k * (sin(uTime*1.7 + ph) * .05 + sin(uTime*4.1 + ph*3.)*.015); transformed.z += k * cos(uTime*1.3 + ph) * .03;`
              : `float k = max(0., position.y - .2) * .016; transformed.x += k * sin(uTime*1.1 + ph + position.y*.6); transformed.z += k * cos(uTime*.9 + ph);
                 transformed += normal * sin(uTime*2.6 + position.x*5. + position.z*4. + ph) * .012;`
          } }`,
      )
    }
    s.vertexShader = s.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      { vec4 wp = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
        #endif
        vW = (modelMatrix * wp).xyz; }`,
    )
    s.fragmentShader = s.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform vec3 uBall; uniform float uSee; varying vec3 vW;`,
    )
    if (o.see)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (uSee > .01) { vec3 ab = uBall - cameraPosition; float L = length(ab); vec3 d = ab / L; vec3 q = vW - cameraPosition; float t = dot(q, d);
          float away = length(q - d * t);
          float rad = mix(1.1, 1.9, clamp(t / L, 0., 1.));
          float keep = max(smoothstep(rad * .55, rad, away), smoothstep(L - .9, L - .3, t));
          keep = mix(1., keep, uSee);
          keep = min(keep, smoothstep(.6, 2.2, t));
          float dith = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          if (keep < dith * .98 + .01) discard; }`,
      )
    if (o.wind === 'leaf')
      s.fragmentShader = s.fragmentShader
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(.16,.12,.05);')
    if (o.baked)
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${NOISE}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
        { // Fine blades of turf up close, fading out before they can shimmer.
          float px = max(length(dFdx(vW.xz)), length(dFdy(vW.xz)));
          vec2 g1 = mat2(.8, .6, -.6, .8) * vW.xz, g2 = mat2(.34, -.94, .94, .34) * vW.xz;
          vec2 warp = vec2(vnoise(vW.xz * 6.), vnoise(vW.zx * 6. + 4.)) * .1;
          float a = vnoise((g1 + warp) * vec2(70., 30.)) + vnoise((g2 - warp) * vec2(64., 27.) + 9.) - 1.;
          float b = vnoise(vW.xz * 9.) - .5;
          float green = smoothstep(.0, .12, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
          diffuseColor.rgb *= 1. + green * (a * .2 * (1. - smoothstep(.006, .02, px)) + b * .08 * (1. - smoothstep(.03, .1, px))); }`)
        .replace('#include <lights_fragment_maps>', `irradiance = vec3(0.);\n#include <lights_fragment_maps>`)
  }
  mat.customProgramCacheKey = () => JSON.stringify(o)
  return mat
}

export function waterMaterial() {
  return new THREE.ShaderMaterial({
    vertexColors: true,
    uniforms: { uTime: shared.uTime, uSun: { value: SUN_DIR } },
    vertexShader: /* glsl */ `varying vec3 vW; varying float vD; void main(){ vD = color.r; vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `${NOISE}
      uniform float uTime; uniform vec3 uSun; varying vec3 vW; varying float vD;
      void main(){
        vec2 p = vW.xz;
        float a = vnoise(p*1.6 + vec2(uTime*.25, uTime*.5)), b = vnoise(p*3.1 - vec2(uTime*.4, -uTime*.3));
        float e = .12;
        vec2 g = vec2(vnoise((p+vec2(e,0.))*2.3 + uTime*.45), vnoise((p+vec2(0.,e))*2.3 + uTime*.45)) - vnoise(p*2.3 + uTime*.45);
        vec3 n = normalize(vec3(-g.x*1.6, 1., -g.y*1.6)), v = normalize(cameraPosition - vW);
        float fr = pow(1. - max(dot(n, v), 0.), 3.);
        vec3 c = mix(vec3(.08,.46,.47), vec3(.01,.19,.28), smoothstep(.1, 1., vD));
        c = mix(c, vec3(.95,.72,.58), fr * .5);
        float caust = smoothstep(.62,.7, a*.55 + b*.5);
        c += vec3(.25,.42,.36) * caust * .16;
        float sp = pow(max(dot(reflect(-uSun, n), v), 0.), 90.);
        c += vec3(1.,.8,.5) * sp * 1.4;
        float foam = smoothstep(.34, .08, vD + (a-.5)*.3) * smoothstep(.25,.65, vnoise(p*5. + uTime*.35)+.18);
        c = mix(c, vec3(.96,.98,.93), foam * .75);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  })
}

export function fallsMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: { uTime: shared.uTime },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: /* glsl */ `${NOISE}
      uniform float uTime; varying vec2 vUv;
      void main(){
        float t = 1. - vUv.y;
        float y = pow(t, .8) * 7.;
        float s = vnoise(vec2(vUv.x*13., y - uTime*2.6)), q = vnoise(vec2(vUv.x*31.+4., y*1.7 - uTime*4.));
        float f = s*.62 + q*.38;
        vec3 c = mix(vec3(.24,.66,.70), vec3(1.,.985,.93), smoothstep(.22,.68, f + t*.22));
        c = mix(c, vec3(1.,.86,.68), .16);
        float edge = smoothstep(0., .1, vUv.x + (s-.5)*.09) * smoothstep(0., .1, 1.-vUv.x + (q-.5)*.09);
        float a = edge * smoothstep(1., .35, t + (f-.5)*.45) * smoothstep(0., .02, t);
        gl_FragColor = vec4(c, a * .96);
        #include <colorspace_fragment>
      }`,
  })
}

export function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    uniforms: { uSun: { value: SUN_DIR } },
    vertexShader: /* glsl */ `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `uniform vec3 uSun; varying vec3 vD;
      void main(){
        vec3 d = normalize(vD); float h = d.y;
        vec3 top = vec3(.20,.42,.70), mid = vec3(.52,.68,.80), hor = vec3(1.,.76,.52), low = vec3(.93,.58,.50), deep = vec3(.50,.44,.62);
        vec3 c = h > 0. ? mix(mix(hor, mid, smoothstep(0.,.3,h)), top, smoothstep(.22,.95,h)) : mix(hor, mix(low, deep, smoothstep(-.3,-.95,h)), smoothstep(0.,-.34,h));
        float s = max(dot(d, normalize(vec3(uSun.x, .17, uSun.z))), 0.);
        c += vec3(1.,.62,.28) * (pow(s, 6.) * .22 + pow(s, 60.) * .4);
        c = mix(c, vec3(1.,.95,.78), smoothstep(.9975,.9985, s));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  })
}
