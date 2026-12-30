import type { Three } from './engine'

export function projectorPedestal(THREE: Three, radius: number, rise: number) {
  const group = new THREE.Group()
  const uTime = { value: 0 }
  const uColor = { value: new THREE.Color(0x4fd8ff) }

  const diskMat = new THREE.ShaderMaterial({
    uniforms: { uTime, uColor },
    vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uColor; varying vec2 vP;
      float band(float r, float c, float w) { return smoothstep(w * 1.4, w * 0.3, abs(r - c)); }
      void main() {
        float r = length(vP);
        if (r > 1.06) discard;
        float a = atan(vP.y, vP.x) / 6.2831853 + 0.5;
        float glow = smoothstep(1.02, 0.0, r) * 0.34;
        float rings = band(r, 0.64, 0.013) * 0.85 + band(r, 0.94, 0.016) * 1.0;
        float arcs = band(r, 0.78, 0.018) * step(0.58, fract(a * 3.0 - uTime * 0.12)) * 0.9;
        float dashes = band(r, 0.88, 0.022) * step(0.45, fract(a * 64.0 + uTime * 0.45)) * 0.72;
        float ticks = band(r, 1.0, 0.028) * step(fract(a * 36.0), 0.14) * 0.85;
        float al = (glow + rings + arcs + dashes + ticks) * 0.72;
        gl_FragColor = vec4(uColor * al, clamp(al, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })
  const disk = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.1, radius * 2.1), diskMat)
  disk.rotation.x = -Math.PI / 2
  group.add(disk)

  const coneMat = new THREE.ShaderMaterial({
    uniforms: { uTime, uColor, uRise: { value: rise } },
    vertexShader: `
      varying vec3 vN; varying vec3 vV; varying float vH; varying vec3 vP;
      void main() {
        vP = position;
        vH = clamp((position.y + 0.5) / 1.0, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime; uniform vec3 uColor;
      varying vec3 vN; varying vec3 vV; varying float vH; varying vec3 vP;
      void main() {
        float edge = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.8);
        float a = atan(vP.z, vP.x);
        float rays = pow(0.5 + 0.5 * sin(a * 8.0 + uTime * 0.35), 5.0)
                   + 0.6 * pow(0.5 + 0.5 * sin(a * 13.0 - uTime * 0.22 + 1.4), 7.0);
        float al = 0.14 * (pow(1.0 - vH, 2.0) * (0.25 + edge) + pow(1.0 - vH, 1.1) * rays * 2.8);
        gl_FragColor = vec4(uColor * al, al);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })
  const coneGeo = new THREE.CylinderGeometry(radius * 1.15, radius * 0.72, rise, 36, 1, true)
  coneGeo.translate(0, rise * 0.5, 0)
  const cone = new THREE.Mesh(coneGeo, coneMat)
  group.add(cone)

  const count = 48
  const pos = new Float32Array(count * 3)
  const seed = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    const s = Math.sin(i * 12.9898) * 43758.5453
    const r1 = s - Math.floor(s)
    const r2 = Math.sin(i * 78.233) * 43758.5453
    const r3 = r2 - Math.floor(r2)
    const r4 = (i * 0.6180339) % 1
    seed[i * 4] = r1 * Math.PI * 2
    seed[i * 4 + 1] = (0.35 + r3 * 0.65) * radius
    seed[i * 4 + 2] = r4
    seed[i * 4 + 3] = 0.12 + r1 * 0.16
  }
  const pGeo = new THREE.BufferGeometry()
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  pGeo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4))
  const moteMat = new THREE.ShaderMaterial({
    uniforms: { uTime, uColor, uRise: { value: rise }, uPx: { value: 3.0 } },
    vertexShader: `
      attribute vec4 aSeed;
      uniform float uTime; uniform float uRise; uniform float uPx;
      varying float vA;
      void main() {
        float t = fract(aSeed.z + uTime * aSeed.w);
        float r = aSeed.y * (1.02 - 0.14 * t);
        float a = aSeed.x + t * 1.25;
        vec4 mv = modelViewMatrix * vec4(cos(a) * r, t * uRise, sin(a) * r, 1.0);
        vA = sin(t * 3.14159) * (1.0 - t * 0.55);
        gl_PointSize = uPx * (0.8 + aSeed.y * 0.7);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float al = 0.55 * vA * smoothstep(0.5, 0.08, d);
        gl_FragColor = vec4(uColor * al, al);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const motes = new THREE.Points(pGeo, moteMat)
  motes.frustumCulled = false
  group.add(motes)

  return {
    group,
    uTime,
    uColor,
    dispose() {
      disk.geometry.dispose()
      diskMat.dispose()
      coneGeo.dispose()
      coneMat.dispose()
      pGeo.dispose()
      moteMat.dispose()
    },
  }
}

export type ProjectorPedestal = ReturnType<typeof projectorPedestal>
