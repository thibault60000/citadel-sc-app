import type { ShaderMaterial, Side } from 'three'
import type { CelestialBody } from '../../../lib/mapdata'
import type { Three } from '../holo/engine'
import { getBakedPlanet } from './planetBake'
import type { MapThemePalette } from './stationLoader'

export const HAS_CLOUDS = new Set(['hurston', 'microtech', 'bloom', 'nyx1', 'monox', 'clio'])

const BACKGROUNDS: Record<string, string> = {
  phosphor: '#020b05',
  blueprint: '#092c6b',
  brass: '#121c17',
  warbird: '#0e110f',
  neon: '#0b031d',
  arcade: '#0c1033',
}

export function readThemePalette(el: HTMLElement): MapThemePalette {
  const cs = getComputedStyle(el)
  const pick = (v: string, fb: string) => cs.getPropertyValue(v).trim() || fb
  const grid = el.closest('.bd-grid')
  const cls = grid?.className ?? ''
  const theme = Object.keys(BACKGROUNDS).find((name) => cls.includes(`bd-grid--${name}`))

  return {
    bg: theme ? BACKGROUNDS[theme] : '#040912',
    cyan: pick('--cyan', '#4fd8ff'),
    green: pick('--green', '#4fdc9c'),
    amber: pick('--amber', '#ffa53d'),
    red: pick('--red', '#ff5a5f'),
    ink: pick('--ink', '#e3f1fb'),
    isLight: theme === 'brass',
    isPhosphor: theme === 'phosphor',
    isBlueprint: theme === 'blueprint',
  }
}

export function planetShader(THREE: Three, body: CelestialBody, showGrid: boolean, pal: MapThemePalette, relief = 0): ShaderMaterial {
  const baked = getBakedPlanet(THREE, body, relief > 0)
  const glowColor = body.biome === 'volcanic' ? '#ff5514' : '#ff9c38'

  return new THREE.ShaderMaterial({
    uniforms: {
      uAlbedo: { value: baked.albedo },
      uBump: { value: baked.bump },
      uAtmo: { value: new THREE.Color(body.atmoColor) },
      uGridCol: { value: new THREE.Color(pal.cyan) },
      uGlowCol: { value: new THREE.Color(glowColor) },
      uSunDir: { value: new THREE.Vector3(1, 0.25, 0.5).normalize() },
      uRelief: { value: relief },
      uGrid: { value: showGrid ? 1 : 0 },
      uNightGlow: { value: body.biome === 'city' ? 1 : 0 },
      uVolcanic: { value: body.biome === 'volcanic' ? 1 : 0 },
      uPhosphor: { value: pal.isPhosphor ? 1 : 0 },
      uBlueprint: { value: pal.isBlueprint ? 1 : 0 },
      uTime: { value: 0 },
    },
    vertexShader: `
      uniform sampler2D uBump;
      uniform float uRelief;
      varying vec3 vPos;
      varying vec2 vUv;
      varying vec3 vWorldN;
      varying vec3 vView;
      void main() {
        vec3 p = normalize(position);
        vPos = p;
        vUv = uv;
        float elev = uRelief > 0.001 ? texture2D(uBump, uv).a : 0.0;
        vec3 displaced = position + normal * (elev * uRelief);
        vec4 mv = modelViewMatrix * vec4(displaced, 1.0);
        vWorldN = normalize(mat3(modelMatrix) * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uAlbedo;
      uniform sampler2D uBump;
      uniform vec3 uAtmo;
      uniform vec3 uGridCol;
      uniform vec3 uGlowCol;
      uniform vec3 uSunDir;
      uniform float uGrid;
      uniform float uNightGlow;
      uniform float uVolcanic;
      uniform float uPhosphor;
      uniform float uBlueprint;
      varying vec3 vPos;
      varying vec2 vUv;
      varying vec3 vWorldN;
      varying vec3 vView;

      void main() {
        vec3 p = normalize(vPos);
        vec4 alb = texture2D(uAlbedo, vUv);
        vec3 surf = alb.rgb;
        float packed = floor(alb.a * 255.0 + 0.5);
        float specMask = mod(packed, 16.0) / 15.0;
        float glowMask = floor(packed / 16.0) / 15.0;

        vec3 nW = normalize(vWorldN);
        vec3 sD = normalize(uSunDir);
        vec3 vD = normalize(vView);

        vec3 up = abs(nW.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 tanX = normalize(cross(up, nW));
        vec3 tanY = cross(nW, tanX);
        vec3 nMap = texture2D(uBump, vUv).xyz * 2.0 - 1.0;
        vec3 nBump = normalize(tanX * nMap.x + tanY * nMap.y + nW * nMap.z);

        float ndlBase = dot(nW, sD);
        float ndlHill = dot(nBump, sD);
        float day = smoothstep(-0.24, 0.34, ndlBase);
        float hill = mix(0.60, 1.30, smoothstep(-0.32, 0.72, ndlHill));
        float diffuse = mix(0.32, 1.08, day) * mix(0.80, hill, 0.40 + 0.60 * day);
        vec3 col = surf * diffuse;

        vec3 halfV = normalize(sD + vD);
        float spec = pow(max(0.0, dot(nBump, halfV)), 32.0) * specMask * day * 0.28;
        col += vec3(0.82, 0.90, 0.98) * spec;

        float twilight = exp(-pow((ndlBase + 0.02) * 6.5, 2.0));
        col += uAtmo * twilight * 0.10;

        if (uNightGlow > 0.5) col += uGlowCol * glowMask * (1.0 - day) * 0.95;
        if (uVolcanic > 0.5) col += uGlowCol * glowMask * 0.92;

        float fres = pow(1.0 - max(0.0, dot(nW, vD)), 3.4);
        col = mix(col, mix(uAtmo, vec3(0.45, 0.68, 0.84), 0.35), clamp(fres * (0.14 + 0.28 * day), 0.0, 0.52));
        col = col / (vec3(1.0) + col * 0.16);

        if (uPhosphor > 0.5) {
          float lum = dot(col, vec3(0.299, 0.587, 0.114));
          col = mix(col * 0.35, uGridCol * (0.22 + lum * 1.15), 0.76);
        } else if (uBlueprint > 0.5) {
          float lum = dot(col, vec3(0.299, 0.587, 0.114));
          col = mix(col * 0.45, mix(vec3(0.08, 0.28, 0.68), vec3(0.86, 0.94, 1.0), lum), 0.64);
        }

        if (uGrid > 0.5) {
          float lat = asin(clamp(p.y, -1.0, 1.0));
          float lon = atan(p.z, p.x);
          float gLat = abs(fract(lat / 0.5235988 + 0.5) - 0.5);
          float gLon = abs(fract(lon / 0.5235988 + 0.5) - 0.5);
          float eq = smoothstep(0.011, 0.002, abs(p.y));
          float line = max(smoothstep(0.016, 0.003, gLat), smoothstep(0.016, 0.003, gLon) * smoothstep(0.96, 0.72, abs(p.y)));
          col = mix(col, uGridCol, clamp(line * 0.18 + eq * 0.16, 0.0, 0.42));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

export function cloudShader(THREE: Three, atmoColor: string): ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(atmoColor).lerp(new THREE.Color('#ffffff'), 0.72) },
      uSunDir: { value: new THREE.Vector3(1, 0.25, 0.5).normalize() },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vPos;
      varying vec3 vWorldN;
      void main() {
        vPos = normalize(position);
        vWorldN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      varying vec3 vPos;
      varying vec3 vWorldN;
      void main() {
        vec3 p = vPos * 3.8 + vec3(uTime * 0.010, 0.0, -uTime * 0.007);
        float c = 0.5 + 0.28 * sin(p.x * 2.1 + cos(p.z * 2.4)) + 0.22 * cos(p.y * 3.4 + sin(p.x * 2.7));
        float alpha = smoothstep(0.62, 0.88, c) * 0.20;
        if (alpha < 0.02) discard;
        float ndl = dot(normalize(vWorldN), normalize(uSunDir));
        float lit = mix(0.28, 0.92, smoothstep(-0.16, 0.28, ndl));
        gl_FragColor = vec4(uColor * lit, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
  })
}

function haloMaterial(THREE: Three, color: string, side: Side, power: string, strength: string): ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) } },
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
        float d = max(0.0, dot(normalize(vN), normalize(vV)));
        float halo = pow(d, ${power}) * ${strength};
        gl_FragColor = vec4(uColor * halo, halo);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side,
  })
}

export const atmosphereMaterial = (THREE: Three, color: string) => haloMaterial(THREE, color, THREE.BackSide, '3.4', '0.52')
export const starGlowMaterial = (THREE: Three, color: string) => haloMaterial(THREE, color, THREE.FrontSide, '3.2', '0.96')
