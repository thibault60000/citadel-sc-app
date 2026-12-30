import type { Three } from './engine'
export { projectorPedestal, type ProjectorPedestal } from './pedestal'
export { MAX_FACES, shieldMaterial } from './shield'
export { quantumFx, type QuantumFx, type QuantumInput } from './quantumFx'

const PROJECTOR_GLSL = `
  uniform float uTime;
  uniform float uTop;
  float projector(float y) {
    float lines = 0.74 + 0.26 * smoothstep(0.25, 0.5, abs(fract(y * 56.0 - uTime * 0.65) - 0.5) * 2.0);
    float shimmer = 0.93 + 0.07 * sin(y * 8.5 - uTime * 2.4);
    float falloff = mix(1.38, 0.80, clamp((y + 0.5) / max(uTop, 0.4), 0.0, 1.0));
    return lines * shimmer * falloff;
  }
`

const GLITCH_GLSL = `
  float hash1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  float glitchOn(float len) {
    float i = floor(uTime / 6.0);
    float t = uTime - i * 6.0;
    float at = 0.6 + hash1(i) * 4.6;
    return step(at, t) * step(t, at + len);
  }
  float glitchSlice(float y) {
    float i = floor(uTime / 6.0);
    return step(abs(y - (-0.3 + hash1(i + 7.1) * uTop * 0.9)), 0.025 + hash1(i + 3.3) * 0.06);
  }
  float glitchShift(float y) {
    float i = floor(uTime / 6.0);
    float on = glitchOn(0.16);
    float jump = step(0.5, hash1(floor(uTime * 24.0)));
    float shake = (hash1(floor(uTime * 40.0)) - 0.5) * 0.01;
    return on * (shake + (0.04 + hash1(i + 5.5) * 0.06) * glitchSlice(y) * (0.5 + jump));
  }
  float glitchFlicker() {
    return 1.0 - glitchOn(0.20) * (0.20 + 0.30 * hash1(floor(uTime * 30.0)));
  }
`

// Writing depth first keeps back faces from showing through the additive hologram.
export function depthPrepassMaterial(THREE: Three, darkFill = false) {
  if (darkFill) {
    return new THREE.MeshBasicMaterial({
      color: 0x051018,
      depthWrite: true,
      side: THREE.FrontSide,
    })
  }
  return new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: true,
    side: THREE.DoubleSide,
  })
}

export function hullMaterial(THREE: Three, body = false) {
  const u = {
    rim: { value: new THREE.Color(0x4fd8ff) },
    alert: { value: new THREE.Color(0xff4c5f) },
    hit: { value: 0 },
    flicker: { value: 0 },
    dmg: { value: 0 },
    flash: { value: 0 },
    alarm: { value: 0 },
    uTime: { value: 0 },
    uTop: { value: body ? 1.8 : 1.2 },
    woundsA: { value: new THREE.Vector3() },
    woundsB: { value: new THREE.Vector3() },
  }

  const m = new THREE.ShaderMaterial({
    uniforms: {
      uRim: u.rim,
      uAlert: u.alert,
      uHit: u.hit,
      uFlicker: u.flicker,
      uDmg: u.dmg,
      uFlash: u.flash,
      uAlarm: u.alarm,
      uTime: u.uTime,
      uTop: u.uTop,
      ...(body ? { uWoundsA: u.woundsA, uWoundsB: u.woundsB } : {}),
    },
    vertexShader: `
      ${body ? 'attribute vec3 aPartA; attribute vec3 aPartB; uniform vec3 uWoundsA; uniform vec3 uWoundsB; varying float vWound;' : ''}
      varying vec3 vN;
      varying vec3 vV;
      varying float vY;
      varying vec3 vLocal;
      ${PROJECTOR_GLSL}
      ${body ? GLITCH_GLSL : ''}
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec4 w = modelMatrix * vec4(position, 1.0);
        vY = w.y;
        vLocal = position;
        ${body ? 'mv.x += glitchShift(vY);' : ''}
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        ${body ? 'vWound = dot(smoothstep(vec3(0.3), vec3(0.7), aPartA), uWoundsA) + dot(smoothstep(vec3(0.3), vec3(0.7), aPartB), uWoundsB);' : ''}
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uRim;
      uniform vec3 uAlert;
      uniform float uHit;
      uniform float uFlicker;
      uniform float uDmg;
      uniform float uFlash;
      uniform float uAlarm;
      varying vec3 vN;
      varying vec3 vV;
      varying float vY;
      varying vec3 vLocal;
      ${body ? 'varying float vWound;' : ''}
      ${PROJECTOR_GLSL}
      ${body ? GLITCH_GLSL : ''}
      float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float vn(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
          mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y),
          f.z
        );
      }
      void main() {
        float fres = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float rim = pow(fres, ${body ? '1.65' : '1.55'});
        float p = projector(vY)${body ? ' * glitchFlicker()' : ''};
        float base = ${body ? '0.10' : '0.26'} + 1.25 * uFlash;
        vec3 baseCol = mix(uRim, uAlert, uAlarm * 0.78);
        vec3 col = baseCol * (base + rim * ${body ? '2.85' : '2.55'}) * p;
        float alpha = (base + rim * ${body ? '1.35' : '1.25'}) * 0.92 * p;

        if (uDmg > 0.15) {
          float dmgEff = clamp((uDmg - 0.15) / 0.85, 0.0, 1.0);
          float n = 0.65 * vn(vLocal * 2.8 + 3.1) + 0.35 * vn(vLocal * 6.4 + 9.7);
          float th = 0.84 - dmgEff * 0.58;
          float m = smoothstep(th, th + 0.05, n);
          float edge = m * (1.0 - smoothstep(th + 0.05, th + 0.11, n));
          float fl = 0.85 + 0.15 * sin(uTime * 3.4 + n * 25.0);
          col = mix(col, uAlert * (0.65 + rim * 1.6 + edge * 1.5) * p * fl, m * 0.92);
          alpha = max(alpha, m * (0.4 + rim * 0.6 + edge * 0.5) * p);
        }

        ${
          body
            ? `
        float sw = glitchOn(0.16) * glitchSlice(vY) * 0.35;
        col += baseCol * sw * 1.2;
        alpha += sw * 0.7;
        col = mix(col, uAlert * (0.55 + 1.5 * rim) * p, clamp(vWound, 0.0, 1.0));
        alpha = max(alpha, clamp(vWound, 0.0, 1.0) * (0.45 + 0.55 * rim));
        `
            : ''
        }

        col = mix(col, uAlert * (0.5 + 1.6 * rim), uHit * 0.85);
        float off = uFlicker * step(0.72, fract(sin(floor(uTime * 18.0) * 91.7) * 4375.5));
        col *= 1.0 - 0.65 * off;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    depthFunc: THREE.LessEqualDepth,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })

  return { material: m, u }
}

export function glassMaterial(THREE: Three) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x88eeff) },
    },
    vertexShader: `
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
        float a = 0.06 + rim * 0.55;
        gl_FragColor = vec4(uColor * (0.25 + rim * 1.1), a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })
}
