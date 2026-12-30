// Station models are fetched from /map/. A simple shape stands in when one is missing.
import type { BufferGeometry, Group, ShaderMaterial } from 'three'
import { loadThree, type Three } from '../holo/engine'

interface StationManifest {
  models: Record<string, { file: string; tris: number; bytes: number }>
  pois: Record<string, string>
}

let manifestPromise: Promise<StationManifest | null> | null = null
let sharedLoaderPromise: Promise<import('three/addons/loaders/GLTFLoader.js').GLTFLoader> | null = null
const geoCache = new Map<string, Promise<BufferGeometry | null>>()

function loadManifest(): Promise<StationManifest | null> {
  if (!manifestPromise) {
    manifestPromise = fetch('/map/index.json')
      .then((r) => (r.ok ? (r.json() as Promise<StationManifest>) : null))
      .catch(() => null)
  }
  return manifestPromise
}

function getLoader() {
  if (!sharedLoaderPromise) {
    sharedLoaderPromise = loadThree().then(({ GLTFLoader, DRACOLoader, MeshoptDecoder }) => {
      const draco = new DRACOLoader()
      const loader = new GLTFLoader().setDRACOLoader(draco)
      if (MeshoptDecoder) loader.setMeshoptDecoder(MeshoptDecoder)
      return loader
    })
  }
  return sharedLoaderPromise
}

export async function loadStationGeometry(poiId: string): Promise<BufferGeometry | null> {
  const manifest = await loadManifest()
  const modelId = manifest?.pois[poiId] ?? (manifest?.models[poiId] ? poiId : null)
  if (!modelId) return null
  const entry = manifest?.models[modelId]
  if (!entry) return null

  const hit = geoCache.get(modelId)
  if (hit) return hit

  const task = (async () => {
    try {
      const loader = await getLoader()
      const gltf = await loader.loadAsync(`/map/${entry.file}`)
      let found: BufferGeometry | null = null
      gltf.scene.traverse((obj) => {
        if (!found && 'isMesh' in obj && (obj as import('three').Mesh).isMesh) {
          const g = (obj as import('three').Mesh).geometry
          if (g && g.attributes.position) found = g.clone()
        }
      })
      return found
    } catch {
      return null
    }
  })()
  geoCache.set(modelId, task)
  return task
}

export interface MapThemePalette {
  bg: string
  cyan: string
  green: string
  amber: string
  red: string
  ink: string
  isLight: boolean
  isPhosphor: boolean
  isBlueprint: boolean
}

export function createStationShader(THREE: Three, accentHex: string, inkHex: string, closeUp = false): ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAccent: { value: new THREE.Color(accentHex) },
      uInk: { value: new THREE.Color(inkHex) },
      uTime: { value: 0 },
      uClose: { value: closeUp ? 1.0 : 0.0 },
    },
    vertexShader: `
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uAccent;
      uniform vec3 uInk;
      uniform float uTime;
      uniform float uClose;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vLocal;

      void main() {
        vec3 n = normalize(vN);
        vec3 v = normalize(vV);
        vec3 keyDir = normalize(vec3(0.65, 0.72, 0.52));
        vec3 fillDir = normalize(vec3(-0.7, -0.25, -0.45));
        float key = max(0.0, dot(n, keyDir));
        float fill = max(0.0, dot(n, fillDir));
        float fres = pow(1.0 - max(0.0, dot(n, v)), 2.2);

        vec3 baseDark = mix(vec3(0.11, 0.15, 0.20), uAccent * 0.24, 0.32);
        vec3 litHull = mix(baseDark, mix(uInk, uAccent, 0.28), key * 0.72 + fill * 0.18);

        float scan = 0.5 + 0.5 * sin(vLocal.y * 42.0 - uTime * 2.2);
        float rim = fres * mix(1.05, 0.78, uClose);
        vec3 col = litHull + uAccent * (rim + scan * 0.08);

        vec3 h = normalize(keyDir + v);
        float spec = pow(max(0.0, dot(n, h)), 28.0) * 0.45;
        col += uInk * spec;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

export function createFallbackStation(
  THREE: Three,
  kind: 'station' | 'commarray' | 'gate' | 'wreck',
  mat: ShaderMaterial,
): { group: Group; disposables: { dispose(): void }[] } {
  const g = new THREE.Group()
  const disp: { dispose(): void }[] = []
  const add = (geo: BufferGeometry, px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(px, py, pz)
    m.rotation.set(rx, ry, rz)
    g.add(m)
    disp.push(geo)
  }

  if (kind === 'commarray') {
    add(new THREE.CylinderGeometry(0.14, 0.18, 1.4, 8))
    add(new THREE.TorusGeometry(0.45, 0.05, 8, 24), 0, 0.15, 0, Math.PI / 2)
    add(new THREE.BoxGeometry(1.5, 0.05, 0.26), 0, -0.1, 0)
    add(new THREE.BoxGeometry(0.26, 0.05, 1.5), 0, -0.1, 0)
  } else if (kind === 'gate') {
    add(new THREE.TorusGeometry(0.72, 0.08, 10, 32))
    add(new THREE.TorusGeometry(0.52, 0.04, 8, 24), 0, 0, 0.12)
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4
      add(new THREE.BoxGeometry(0.14, 0.5, 0.22), Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0, 0, 0, a)
    }
  } else {
    add(new THREE.CylinderGeometry(0.16, 0.22, 1.5, 10))
    add(new THREE.TorusGeometry(0.58, 0.09, 10, 28), 0, 0.18, 0, Math.PI / 2)
    add(new THREE.BoxGeometry(1.35, 0.12, 0.14), 0, 0.18, 0)
    add(new THREE.BoxGeometry(0.14, 0.12, 1.35), 0, 0.18, 0)
    add(new THREE.BoxGeometry(0.82, 0.08, 0.28), 0, -0.38, 0)
  }
  return { group: g, disposables: disp }
}
