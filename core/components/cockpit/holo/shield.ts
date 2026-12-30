import type { ShaderMaterial } from 'three'
import type { Three } from './engine'

export const MAX_FACES = 6

export function shieldMaterial(THREE: Three): ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      tint: { value: new THREE.Color(0x4fd8ff) },
      faces: { value: new Array(MAX_FACES).fill(1) },
      flash: { value: new Array(MAX_FACES).fill(0) },
      ripple: { value: new Array(MAX_FACES).fill(0) },
      count: { value: 1 },
      opacity: { value: 1 },
      time: { value: 0 },
    },
    vertexShader: `varying vec3 vD; varying vec3 vN; varying vec3 vV;
      void main() {
        vD = normalize(position);
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-p.xyz);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `uniform vec3 tint; uniform float faces[${MAX_FACES}]; uniform float flash[${MAX_FACES}]; uniform float ripple[${MAX_FACES}]; uniform int count; uniform float opacity; uniform float time;
      varying vec3 vD; varying vec3 vN; varying vec3 vV;
      void main() {
        if (opacity <= 0.005) discard;
        vec3 d = normalize(vD);
        vec3 a = abs(d);
        int i = 0;
        float seam = 1.0;
        vec3 center = vec3(-1.0, 0.0, 0.0);
        if (count == 2) {
          i = d.x < 0.0 ? 0 : 1;
          seam = a.x;
          center = i == 0 ? vec3(-1.0, 0.0, 0.0) : vec3(1.0, 0.0, 0.0);
        } else if (count == 4) {
          i = a.x >= a.z ? (d.x < 0.0 ? 0 : 1) : (d.z > 0.0 ? 2 : 3);
          seam = abs(a.x - a.z);
          center = i == 0 ? vec3(-1.0, 0.0, 0.0) : i == 1 ? vec3(1.0, 0.0, 0.0) : i == 2 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 0.0, -1.0);
        } else if (count == 6) {
          if (a.y >= a.x && a.y >= a.z) { i = d.y > 0.0 ? 4 : 5; seam = min(a.y - a.x, a.y - a.z); center = i == 4 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, -1.0, 0.0); }
          else if (a.x >= a.z) { i = d.x < 0.0 ? 0 : 1; seam = min(a.x - a.z, a.x - a.y); center = i == 0 ? vec3(-1.0, 0.0, 0.0) : vec3(1.0, 0.0, 0.0); }
          else { i = d.z > 0.0 ? 2 : 3; seam = min(a.z - a.x, a.z - a.y); center = i == 2 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 0.0, -1.0); }
        } else if (count > 1) {
          float t = (atan(d.z, -d.x) + 3.14159265) / 6.2831853 * float(count);
          i = int(floor(t)) % count;
          seam = min(fract(t), 1.0 - fract(t)) * 1.5;
        }
        float lv = faces[i];
        float fl = flash[i];
        float rp = ripple[i];
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
        float hex = 0.85 + 0.15 * sin(d.y * 56.0 + time * 1.4) * sin(atan(d.z, d.x) * 38.0);
        float line = count > 1 ? smoothstep(0.035, 0.0, seam) * 0.38 : 0.0;
        float dist = acos(clamp(dot(d, center), -1.0, 1.0));
        float wave = fl * smoothstep(0.18, 0.0, abs(dist - rp * 1.35)) * 0.95;
        float alpha = ((f * (0.06 + 0.34 * lv) * hex + line * lv * 0.72) * step(0.005, lv + fl) + fl * (0.22 + 0.8 * f) + wave) * opacity;
        vec3 c = mix(tint, vec3(1.0, 0.92, 0.85), clamp(fl * 0.55 + wave * 0.7, 0.0, 1.0));
        gl_FragColor = vec4(c * alpha, clamp(alpha, 0.0, 1.0));
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
}
