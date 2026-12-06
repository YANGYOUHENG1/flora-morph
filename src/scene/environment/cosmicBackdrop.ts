import * as THREE from 'three'
import type { StyleId } from '../../types/flora'

interface BackdropStyleConfig {
  topColor: string
  midColor: string
  horizonColor: string
  nebulaA: string
  nebulaB: string
  nebulaC: string
  nebulaIntensity: number
  gridOpacity: number
  lightMode: number
  starOpacity: number
  haloColor: string
  haloOpacity: number
  backRimColor: string
  backRimIntensity: number
}

export const BACKDROP_CONFIGS: Record<StyleId, BackdropStyleConfig> = {
  celadon: {
    topColor: '#EAE4D9',
    midColor: '#F1ECE3',
    horizonColor: '#E8E1D5',
    nebulaA: '#FAF7F1',
    nebulaB: '#EFEAE0',
    nebulaC: '#F4EFE6',
    nebulaIntensity: 0.0,
    gridOpacity: 0.0,
    lightMode: 1.0,
    starOpacity: 0.0,
    haloColor: '#FAF7F0',
    haloOpacity: 0.0,
    backRimColor: '#D6E8E0',
    backRimIntensity: 0.45,
  },
  mercury: {
    topColor: '#04060A',
    midColor: '#0A101C',
    horizonColor: '#0E1726',
    nebulaA: '#283A56',
    nebulaB: '#5B6F8E',
    nebulaC: '#8EA4C4',
    nebulaIntensity: 0.42,
    gridOpacity: 0.0,
    lightMode: 0.0,
    starOpacity: 0.92,
    haloColor: '#6E8AB8',
    haloOpacity: 0.34,
    backRimColor: '#A8C4EA',
    backRimIntensity: 1.34,
  },
  telemetry: {
    topColor: '#02060B',
    midColor: '#03111A',
    horizonColor: '#06202E',
    nebulaA: '#0A3448',
    nebulaB: '#166078',
    nebulaC: '#2994B0',
    nebulaIntensity: 0.36,
    gridOpacity: 0.16,
    lightMode: 0.0,
    starOpacity: 0.88,
    haloColor: '#1E8EB0',
    haloOpacity: 0.3,
    backRimColor: '#48DCFA',
    backRimIntensity: 1.24,
  },
  prism: {
    topColor: '#060916',
    midColor: '#0C0F24',
    horizonColor: '#16122E',
    nebulaA: '#1E5D82',
    nebulaB: '#522C7A',
    nebulaC: '#8E6838',
    nebulaIntensity: 0.52,
    gridOpacity: 0.0,
    lightMode: 0.0,
    starOpacity: 0.96,
    haloColor: '#6D68B8',
    haloOpacity: 0.36,
    backRimColor: '#9CC4FF',
    backRimIntensity: 1.28,
  },
  magma: {
    topColor: '#050406',
    midColor: '#090505',
    horizonColor: '#2A0B05',
    nebulaA: '#3A1106',
    nebulaB: '#6E2209',
    nebulaC: '#9E3810',
    nebulaIntensity: 0.42,
    gridOpacity: 0.0,
    lightMode: 0.0,
    starOpacity: 0.86,
    haloColor: '#B83C12',
    haloOpacity: 0.34,
    backRimColor: '#FF6B2B',
    backRimIntensity: 1.24,
  },
  chimera: {
    topColor: '#05060C',
    midColor: '#090B16',
    horizonColor: '#121322',
    nebulaA: '#164A62',
    nebulaB: '#6B4F28',
    nebulaC: '#49366E',
    nebulaIntensity: 0.48,
    gridOpacity: 0.05,
    lightMode: 0.0,
    starOpacity: 0.96,
    haloColor: '#7C85A8',
    haloOpacity: 0.34,
    backRimColor: '#CFE0F8',
    backRimIntensity: 1.26,
  },
}

export interface CosmicBackdrop {
  group: THREE.Group
  applyImmediate: (styleId: StyleId, camera: THREE.Camera, target: THREE.Vector3) => void
  update: (
    dt: number,
    elapsed: number,
    styleId: StyleId,
    camera: THREE.Camera,
    target: THREE.Vector3,
  ) => void
  setPixelRatio: (dpr: number) => void
  dispose: () => void
}

function seededRand(i: number, salt: number): number {
  const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453123
  return s - Math.floor(s)
}

/**
 * Procedural Deep-Space Sky Dome, 2-Layer 3D Parallax Starfield,
 * and Camera-Aligned Atmospheric Backlight Halo (100% GPU shaders, fog: false).
 */
export function createCosmicBackdrop(initialStyle: StyleId): CosmicBackdrop {
  const group = new THREE.Group()
  const initCfg = BACKDROP_CONFIGS[initialStyle]

  const uTime = { value: 0 }
  const uDpr = { value: Math.min(window.devicePixelRatio || 1, 1.5) }
  const uTopColor = { value: new THREE.Color(initCfg.topColor) }
  const uMidColor = { value: new THREE.Color(initCfg.midColor) }
  const uHorizonColor = { value: new THREE.Color(initCfg.horizonColor) }
  const uNebulaA = { value: new THREE.Color(initCfg.nebulaA) }
  const uNebulaB = { value: new THREE.Color(initCfg.nebulaB) }
  const uNebulaC = { value: new THREE.Color(initCfg.nebulaC) }
  const uNebulaIntensity = { value: initCfg.nebulaIntensity }
  const uGridOpacity = { value: initCfg.gridOpacity }
  const uLightMode = { value: initCfg.lightMode }
  const uViewDir = { value: new THREE.Vector3(0, 0, -1) }
  const uStarOpacity = { value: initCfg.starOpacity }
  const uHaloColor = { value: new THREE.Color(initCfg.haloColor) }
  const uHaloOpacity = { value: initCfg.haloOpacity }

  // Reusable targets for smooth Lerp (zero per-frame allocations)
  const tgtTop = new THREE.Color()
  const tgtMid = new THREE.Color()
  const tgtHorizon = new THREE.Color()
  const tgtNebA = new THREE.Color()
  const tgtNebB = new THREE.Color()
  const tgtNebC = new THREE.Color()
  const tgtHalo = new THREE.Color()
  const camFwd = new THREE.Vector3()

  // ---------------------------------------------------------------------------
  // 1. Procedural Deep-Space Cosmic Nebula Sky Dome (Radius 58, BackSide)
  // ---------------------------------------------------------------------------
  const domeGeo = new THREE.SphereGeometry(58, 40, 28)
  const domeMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime,
      uTopColor,
      uMidColor,
      uHorizonColor,
      uNebulaA,
      uNebulaB,
      uNebulaC,
      uNebulaIntensity,
      uGridOpacity,
      uLightMode,
      uViewDir,
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uNebulaA;
      uniform vec3 uNebulaB;
      uniform vec3 uNebulaC;
      uniform float uNebulaIntensity;
      uniform float uGridOpacity;
      uniform float uLightMode;
      uniform vec3 uViewDir;
      varying vec3 vDir;

      // Seam-free 3D value noise on unit sphere
      float hash3(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise3(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(
            mix(hash3(i + vec3(0.0, 0.0, 0.0)), hash3(i + vec3(1.0, 0.0, 0.0)), f.x),
            mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x),
            f.y
          ),
          mix(
            mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x),
            mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x),
            f.y
          ),
          f.z
        );
      }

      float fbm3(vec3 p) {
        float sum = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 4; i++) {
          sum += amp * noise3(p);
          p = p * 2.04 + vec3(13.7, -7.3, 5.1);
          amp *= 0.5;
        }
        return sum;
      }

      void main() {
        vec3 dir = normalize(vDir + vec3(0.0, 0.0, 1e-6));
        float y = dir.y;

        // Vertical cosmic base gradient: lower horizon -> equatorial mid -> deep zenith
        float upMix = smoothstep(-0.18, 0.65, y);
        float lowGlow = smoothstep(0.28, -0.78, y);
        vec3 baseSky = mix(uMidColor, uTopColor, upMix);
        baseSky = mix(baseSky, uHorizonColor, lowGlow * 0.85);

        // Slow drifting 3D cosmic nebula bands (seam-free across sphere)
        float t = uTime * 0.018;
        vec3 q = dir * 2.35 + vec3(t, -t * 0.45, t * 0.65);
        float n1 = fbm3(q);
        float n2 = fbm3(dir * 3.8 + vec3(n1 * 1.15, -t * 0.8, n1 * 0.7));

        // Tilted galactic ribbon mask
        float bandAxis = abs(dir.y * 0.78 + dir.x * 0.42 - dir.z * 0.28);
        float ribbon = smoothstep(0.68, 0.04, bandAxis);
        float cloudA = smoothstep(0.36, 0.78, n1) * (0.45 + 0.55 * ribbon);
        float cloudB = smoothstep(0.42, 0.82, n2) * (0.35 + 0.65 * ribbon);

        vec3 nebula = (uNebulaA * cloudA + uNebulaB * cloudB * 0.82) * uNebulaIntensity;
        // Subtle 3rd-tone aurora filament (e.g. soft pale gold inside Prism, ice-silver in Mercury)
        float fineVeil = pow(max(n1 * n2, 0.0001), 1.65) * ribbon * uNebulaIntensity;
        nebula += uNebulaC * fineVeil * 0.58;

        vec3 darkSpace = baseSky + nebula;

        // Subtle spherical latitude/longitude telemetry graticule lines (03 TELEMETRY / 06 CHIMERA)
        if (uGridOpacity > 0.003) {
          float lon = atan(dir.z, dir.x + 1e-6);
          float lat = asin(clamp(dir.y, -1.0, 1.0));
          float lonLine = 1.0 - smoothstep(0.0, 0.018, abs(sin(lon * 12.0)));
          float latLine = 1.0 - smoothstep(0.0, 0.016, abs(sin(lat * 10.0)));
          float poleFade = smoothstep(0.97, 0.68, abs(dir.y));
          float grid = max(lonLine, latLine) * poleFade * uGridOpacity;
          darkSpace += vec3(0.12, 0.62, 0.76) * grid;
        }

        // 01 CELADON serene archival xuan-paper gallery gradient (linear uniforms: #EAE4D9 rim -> #FAF7F1 center)
        float viewAlign = clamp(dot(dir, normalize(uViewDir + vec3(0.0, 0.0, 1e-6))), -1.0, 1.0);
        float centerAura = smoothstep(0.32, 0.99, viewAlign);
        float paperGrain = (n1 - 0.5) * 0.014;
        vec3 paperColor = mix(uTopColor, uNebulaA, centerAura * 0.85 + 0.1) + paperGrain;

        vec3 finalCol = mix(darkSpace, paperColor, uLightMode);
        gl_FragColor = vec4(clamp(finalCol, vec3(0.0), vec3(1.15)), 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  })
  const domeMesh = new THREE.Mesh(domeGeo, domeMat)
  domeMesh.renderOrder = -20
  domeMesh.frustumCulled = false
  group.add(domeMesh)

  // ---------------------------------------------------------------------------
  // 2. Far Background Micro-Starfield (1,500 stars on radius 34-50, 100% GPU)
  // ---------------------------------------------------------------------------
  const FAR_STAR_COUNT = 1500
  const farPos = new Float32Array(FAR_STAR_COUNT * 3)
  const farCol = new Float32Array(FAR_STAR_COUNT * 3)
  const farMeta = new Float32Array(FAR_STAR_COUNT * 3) // [size, phase, speed]

  const starPalette = [
    new THREE.Color('#EEF4FF'), // Crisp cool white
    new THREE.Color('#B4D2FF'), // Ice blue giant
    new THREE.Color('#FFE7C4'), // Warm pale gold
    new THREE.Color('#D8E2F2'), // Silver pearl
    new THREE.Color('#C8E4FF'), // Soft sapphire white
  ]

  for (let i = 0; i < FAR_STAR_COUNT; i++) {
    const u = seededRand(i, 1) * 2 - 1
    const theta = seededRand(i, 2) * Math.PI * 2
    const sinPhi = Math.sqrt(Math.max(0, 1 - u * u))
    const r = 34 + seededRand(i, 3) * 16

    farPos[i * 3] = r * sinPhi * Math.cos(theta)
    farPos[i * 3 + 1] = r * u
    farPos[i * 3 + 2] = r * sinPhi * Math.sin(theta)

    const col = starPalette[Math.floor(seededRand(i, 4) * starPalette.length)]
    const lum = 0.45 + Math.pow(seededRand(i, 5), 1.8) * 0.55
    farCol[i * 3] = col.r * lum
    farCol[i * 3 + 1] = col.g * lum
    farCol[i * 3 + 2] = col.b * lum

    farMeta[i * 3] = 1.2 + Math.pow(seededRand(i, 6), 2.4) * 2.55 // 1.2 - 3.75px
    farMeta[i * 3 + 1] = seededRand(i, 7) * Math.PI * 2
    farMeta[i * 3 + 2] = 0.65 + seededRand(i, 8) * 1.95
  }

  const farGeo = new THREE.BufferGeometry()
  farGeo.setAttribute('position', new THREE.BufferAttribute(farPos, 3))
  farGeo.setAttribute('aColor', new THREE.BufferAttribute(farCol, 3))
  farGeo.setAttribute('aMeta', new THREE.BufferAttribute(farMeta, 3))

  const farMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime,
      uDpr,
      uStarOpacity,
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute vec3 aMeta;
      uniform float uTime;
      uniform float uDpr;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = aColor;
        float tw = 0.62 + 0.38 * sin(uTime * aMeta.z + aMeta.y);
        vTwinkle = tw;
        gl_PointSize = clamp(aMeta.x * uDpr * (0.85 + 0.15 * tw), 1.2, 3.8);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uStarOpacity;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        if (uStarOpacity <= 0.004) discard;
        vec2 uv = gl_PointCoord - vec2(0.5);
        float r = length(uv);
        if (r > 0.5) discard;
        float core = smoothstep(0.5, 0.04, r);
        float alpha = core * vTwinkle * uStarOpacity * 0.85;
        // Strictly capped below bloom threshold (<0.82) for crisp pinpoint stars without bloom flicker
        gl_FragColor = vec4(min(vColor * (0.72 + 0.16 * vTwinkle), vec3(0.8)), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  })
  const farStars = new THREE.Points(farGeo, farMat)
  farStars.renderOrder = -15
  farStars.frustumCulled = false
  group.add(farStars)

  // ---------------------------------------------------------------------------
  // 3. Mid-Ground 3D Parallax Starlight Motes (240 stars on radius 12-28 with subtle cross glint)
  // ---------------------------------------------------------------------------
  const MID_STAR_COUNT = 240
  const midPos = new Float32Array(MID_STAR_COUNT * 3)
  const midCol = new Float32Array(MID_STAR_COUNT * 3)
  const midMeta = new Float32Array(MID_STAR_COUNT * 3) // [size, phase, speed]

  for (let i = 0; i < MID_STAR_COUNT; i++) {
    const u = seededRand(i, 21) * 2 - 1
    const theta = seededRand(i, 22) * Math.PI * 2
    const sinPhi = Math.sqrt(Math.max(0, 1 - u * u))
    const r = 12 + seededRand(i, 23) * 16

    midPos[i * 3] = r * sinPhi * Math.cos(theta)
    midPos[i * 3 + 1] = r * u * 0.82
    midPos[i * 3 + 2] = r * sinPhi * Math.sin(theta)

    const col = starPalette[i % starPalette.length]
    midCol[i * 3] = col.r
    midCol[i * 3 + 1] = col.g
    midCol[i * 3 + 2] = col.b

    midMeta[i * 3] = 5.5 + Math.pow(seededRand(i, 25), 1.8) * 7.5
    midMeta[i * 3 + 1] = seededRand(i, 26) * Math.PI * 2
    midMeta[i * 3 + 2] = 0.55 + seededRand(i, 27) * 1.4
  }

  const midGeo = new THREE.BufferGeometry()
  midGeo.setAttribute('position', new THREE.BufferAttribute(midPos, 3))
  midGeo.setAttribute('aColor', new THREE.BufferAttribute(midCol, 3))
  midGeo.setAttribute('aMeta', new THREE.BufferAttribute(midMeta, 3))

  const midMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime,
      uDpr,
      uStarOpacity,
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute vec3 aMeta;
      uniform float uTime;
      uniform float uDpr;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = aColor;
        vTwinkle = 0.58 + 0.42 * sin(uTime * aMeta.z + aMeta.y);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float distScale = 22.0 / max(6.0, -mv.z);
        gl_PointSize = clamp(aMeta.x * distScale * uDpr, 3.0, 15.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uStarOpacity;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        if (uStarOpacity <= 0.004) discard;
        vec2 uv = (gl_PointCoord - vec2(0.5)) * 2.0;
        float r = length(uv);
        if (r > 1.0) discard;
        // Delicate central star core + subtle 4-point cross star-glint (十字星芒)
        float core = exp(-r * r * 14.0);
        float crossH = exp(-abs(uv.y) * 16.0) * exp(-abs(uv.x) * 3.8);
        float crossV = exp(-abs(uv.x) * 16.0) * exp(-abs(uv.y) * 3.8);
        float shape = core * 0.85 + (crossH + crossV) * 0.34;
        float alpha = clamp(shape * vTwinkle * uStarOpacity * 0.65, 0.0, 0.85);
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(min(vColor * 0.78, vec3(0.8)), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  })
  const midStars = new THREE.Points(midGeo, midMat)
  midStars.renderOrder = -12
  midStars.frustumCulled = false
  group.add(midStars)

  // ---------------------------------------------------------------------------
  // 4. Camera-Aligned Soft Atmospheric Backlight Halo Behind the Flower
  // ---------------------------------------------------------------------------
  const haloGeo = new THREE.PlaneGeometry(11.5, 11.5, 1, 1)
  const haloMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime,
      uHaloColor,
      uHaloOpacity,
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uHaloColor;
      uniform float uHaloOpacity;
      varying vec2 vUv;
      void main() {
        if (uHaloOpacity <= 0.003) discard;
        vec2 p = (vUv - vec2(0.5)) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float breath = 0.94 + 0.06 * sin(uTime * 0.8);
        // Ultra-smooth Gaussian atmospheric aura behind flower silhouette
        float glow = exp(-r * r * 3.6) * smoothstep(1.0, 0.25, r);
        float alpha = glow * uHaloOpacity * breath;
        gl_FragColor = vec4(uHaloColor * 0.72, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  })
  const haloMesh = new THREE.Mesh(haloGeo, haloMat)
  haloMesh.renderOrder = -8
  haloMesh.frustumCulled = false
  group.add(haloMesh)

  const applyImmediate = (
    styleId: StyleId,
    camera: THREE.Camera,
    target: THREE.Vector3,
  ): void => {
    const cfg = BACKDROP_CONFIGS[styleId]
    uTopColor.value.set(cfg.topColor)
    uMidColor.value.set(cfg.midColor)
    uHorizonColor.value.set(cfg.horizonColor)
    uNebulaA.value.set(cfg.nebulaA)
    uNebulaB.value.set(cfg.nebulaB)
    uNebulaC.value.set(cfg.nebulaC)
    uNebulaIntensity.value = cfg.nebulaIntensity
    uGridOpacity.value = cfg.gridOpacity
    uLightMode.value = cfg.lightMode
    uStarOpacity.value = cfg.starOpacity
    uHaloColor.value.set(cfg.haloColor)
    uHaloOpacity.value = cfg.haloOpacity

    camera.getWorldDirection(camFwd)
    uViewDir.value.copy(camFwd)
    domeMesh.position.copy(camera.position)

    const showStars = cfg.starOpacity > 0.005
    farStars.visible = showStars
    midStars.visible = showStars

    haloMesh.visible = cfg.haloOpacity > 0.005
    if (haloMesh.visible) {
      haloMesh.position.copy(target).addScaledVector(camFwd, 5.2)
      haloMesh.quaternion.copy(camera.quaternion)
    }
  }

  const update = (
    dt: number,
    elapsed: number,
    styleId: StyleId,
    camera: THREE.Camera,
    target: THREE.Vector3,
  ): void => {
    const cfg = BACKDROP_CONFIGS[styleId]
    const k = 1 - Math.exp(-dt * 3.4)

    uTime.value = elapsed
    uTopColor.value.lerp(tgtTop.set(cfg.topColor), k)
    uMidColor.value.lerp(tgtMid.set(cfg.midColor), k)
    uHorizonColor.value.lerp(tgtHorizon.set(cfg.horizonColor), k)
    uNebulaA.value.lerp(tgtNebA.set(cfg.nebulaA), k)
    uNebulaB.value.lerp(tgtNebB.set(cfg.nebulaB), k)
    uNebulaC.value.lerp(tgtNebC.set(cfg.nebulaC), k)
    uNebulaIntensity.value += (cfg.nebulaIntensity - uNebulaIntensity.value) * k
    uGridOpacity.value += (cfg.gridOpacity - uGridOpacity.value) * k
    uLightMode.value += (cfg.lightMode - uLightMode.value) * k
    uStarOpacity.value += (cfg.starOpacity - uStarOpacity.value) * k
    uHaloColor.value.lerp(tgtHalo.set(cfg.haloColor), k)
    uHaloOpacity.value += (cfg.haloOpacity - uHaloOpacity.value) * k

    camera.getWorldDirection(camFwd)
    uViewDir.value.copy(camFwd)

    // Keep sky dome centered on camera so horizon never shifts unnaturally on zoom
    domeMesh.position.copy(camera.position)

    // Gentle cosmic drift of distant & mid-ground starfields
    const showStars = uStarOpacity.value > 0.005
    farStars.visible = showStars
    midStars.visible = showStars
    if (showStars) {
      farStars.rotation.y = elapsed * 0.0075
      farStars.rotation.x = Math.sin(elapsed * 0.02) * 0.03
      midStars.rotation.y = elapsed * 0.014
    }

    // Position soft atmospheric halo cleanly behind the flower facing camera
    haloMesh.visible = uHaloOpacity.value > 0.005
    if (haloMesh.visible) {
      haloMesh.position.copy(target).addScaledVector(camFwd, 5.2)
      haloMesh.quaternion.copy(camera.quaternion)
    }
  }

  const setPixelRatio = (dpr: number): void => {
    uDpr.value = dpr
  }

  const dispose = (): void => {
    domeGeo.dispose()
    domeMat.dispose()
    farGeo.dispose()
    farMat.dispose()
    midGeo.dispose()
    midMat.dispose()
    haloGeo.dispose()
    haloMat.dispose()
  }

  return {
    group,
    applyImmediate,
    update,
    setPixelRatio,
    dispose,
  }
}
