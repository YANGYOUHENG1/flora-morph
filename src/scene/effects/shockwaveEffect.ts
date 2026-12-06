import * as THREE from 'three'
import type { TransitionMode } from '../../types/flora'
import { GOLDEN_ANGLE } from '../geometry/flowerGeometry'

export const FIBONACCI_LATTICE_RADIUS = 2.85

export interface FibonacciLatticeNode {
  index: number
  pos: THREE.Vector3
  yNorm: number
  ringR: number
  theta: number
  lon: number // normalized [0, 2PI)
  lonNorm: number // normalized [0, 1)
}

/**
 * Deterministic 40-node Golden-Angle Fibonacci Sphere lattice centered at origin.
 * Azimuths strictly match petal phyllotaxis angles (i * GOLDEN_ANGLE) so every petal
 * flies outward along a crisp non-crossing straight line straight to its constellation anchor.
 */
export function buildFibonacciLatticeNodes(
  count = 40,
  radius = FIBONACCI_LATTICE_RADIUS,
): FibonacciLatticeNode[] {
  const nodes: FibonacciLatticeNode[] = []
  const twoPi = Math.PI * 2
  const denom = Math.max(1, count - 1)
  for (let i = 0; i < count; i++) {
    const t = i / denom
    const yNorm = THREE.MathUtils.lerp(0.9, -0.76, t)
    const ringR = Math.sqrt(Math.max(0.02, 1 - yNorm * yNorm))
    const theta = i * GOLDEN_ANGLE
    const lon = ((theta % twoPi) + twoPi) % twoPi
    const pos = new THREE.Vector3(
      Math.sin(theta) * ringR * radius,
      yNorm * radius,
      Math.cos(theta) * ringR * radius,
    )
    nodes.push({
      index: i,
      pos,
      yNorm,
      ringR,
      theta,
      lon,
      lonNorm: lon / twoPi,
    })
  }
  return nodes
}

/**
 * Builds a curved spherical meridian aurora ribbon centered on azimuth 0 (x=sin(lon), z=cos(lon)).
 * UV.x = 0 (trailing tail at -0.44 rad) .. 1 (razor-sharp leading meridian edge at +0.06 rad).
 */
function createMeridianArcGeometry(radius: number, uSeg = 20, vSeg = 36): THREE.BufferGeometry {
  const vertCount = (uSeg + 1) * (vSeg + 1)
  const positions = new Float32Array(vertCount * 3)
  const uvs = new Float32Array(vertCount * 2)
  const indices: number[] = []

  let p = 0
  let uPtr = 0
  for (let iv = 0; iv <= vSeg; iv++) {
    const v = iv / vSeg
    const polar = THREE.MathUtils.lerp(0.16, Math.PI - 0.2, v)
    const sinP = Math.sin(polar)
    const cosP = Math.cos(polar)
    for (let iu = 0; iu <= uSeg; iu++) {
      const u = iu / uSeg
      const dLon = THREE.MathUtils.lerp(-0.46, 0.06, u)
      positions[p++] = Math.sin(dLon) * sinP * radius
      positions[p++] = cosP * radius
      positions[p++] = Math.cos(dLon) * sinP * radius
      uvs[uPtr++] = u
      uvs[uPtr++] = v
    }
  }
  const row = uSeg + 1
  for (let iv = 0; iv < vSeg; iv++) {
    for (let iu = 0; iu < uSeg; iu++) {
      const a = iv * row + iu
      const b = a + 1
      const c = a + row
      const d = c + 1
      indices.push(a, b, c, b, d, c)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  return geo
}

export interface ShockwaveEffect {
  group: THREE.Group
  trigger: (
    mode: TransitionMode,
    primaryHex: string,
    secondaryHex: string,
    isLightMode: boolean,
    duration?: number,
    radiusScale?: number,
  ) => void
  setPhaseState: (active: number, radius: number) => void
  setLaserState: (active: number, scanY: number, apexFlash: number, printRainActive: number) => void
  triggerArmillaryEcho: (localY: number) => void
  setSingularityState: (progress: number, charge: number, burstProgress: number) => void
  setConstellationState: (
    yaw: number,
    grow: number,
    sweepLon: number,
    sweepActive: number,
    dissolve: number,
  ) => void
  setCascadeState: (progress: number, mistSurge: number, risePhase: number) => void
  setRiftState: (yaw: number, openAmount: number, climaxFlash: number, closePulse: number) => void
  setWarmUpVisible: (visible: boolean) => void
  update: (dt: number) => void
  setPixelRatio: (dpr: number) => void
  dispose: () => void
}

function seededRand(i: number, salt: number): number {
  const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453123
  return s - Math.floor(s)
}

interface RibbonSpec {
  turns: number
  startAngle: number
  handedness: number
  radiusMin: number
  radiusMax: number
  yStart: number
  yEnd: number
  halfWidth: number
  tiltX: number
  tiltZ: number
  phaseOffset: number
}

/**
 * Builds a smooth 3D helical silk light-ribbon strip around the flower sculpture.
 */
function createSilkRibbonGeometry(spec: RibbonSpec, segments = 96): THREE.BufferGeometry {
  const vertCount = (segments + 1) * 2
  const positions = new Float32Array(vertCount * 3)
  const uvs = new Float32Array(vertCount * 2)
  const indices: number[] = []

  const center = new THREE.Vector3()
  const tangent = new THREE.Vector3()
  const radial = new THREE.Vector3()
  const side = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  const pPrev = new THREE.Vector3()
  const pNext = new THREE.Vector3()

  const samplePoint = (t: number, out: THREE.Vector3): THREE.Vector3 => {
    const angle = spec.startAngle + spec.handedness * t * spec.turns * Math.PI * 2
    const bell = Math.sin(t * Math.PI)
    const r = THREE.MathUtils.lerp(spec.radiusMin, spec.radiusMax, Math.pow(bell, 0.72))
    const y =
      THREE.MathUtils.lerp(spec.yStart, spec.yEnd, t) +
      Math.sin(t * Math.PI * 2.5 + spec.phaseOffset) * 0.28
    out.set(Math.cos(angle) * r, y, Math.sin(angle) * r)
    return out
  }

  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    samplePoint(t, center)
    samplePoint(Math.max(0, t - 0.005), pPrev)
    samplePoint(Math.min(1, t + 0.005), pNext)

    tangent.subVectors(pNext, pPrev).normalize()
    radial.set(center.x, 0, center.z)
    if (radial.lengthSq() < 1e-5) {
      radial.set(1, 0, 0)
    } else {
      radial.normalize()
    }

    side.crossVectors(tangent, radial).normalize()
    const twistAngle = t * Math.PI * 2.2 + spec.phaseOffset
    const cosT = Math.cos(twistAngle)
    const sinT = Math.sin(twistAngle)
    side
      .set(
        side.x * cosT + up.x * sinT * 0.45 + radial.x * sinT * 0.35,
        side.y * cosT + up.y * sinT * 0.45,
        side.z * cosT + up.z * sinT * 0.45 + radial.z * sinT * 0.35,
      )
      .normalize()

    const taper = Math.sin(t * Math.PI)
    const hw = spec.halfWidth * (0.18 + 0.82 * Math.pow(taper, 0.55))

    const idx0 = i * 2
    const idx1 = idx0 + 1

    positions[idx0 * 3] = center.x - side.x * hw
    positions[idx0 * 3 + 1] = center.y - side.y * hw
    positions[idx0 * 3 + 2] = center.z - side.z * hw

    positions[idx1 * 3] = center.x + side.x * hw
    positions[idx1 * 3 + 1] = center.y + side.y * hw
    positions[idx1 * 3 + 2] = center.z + side.z * hw

    uvs[idx0 * 2] = t
    uvs[idx0 * 2 + 1] = 0
    uvs[idx1 * 2] = t
    uvs[idx1 * 2 + 1] = 1

    if (i < segments) {
      indices.push(idx0, idx1, idx0 + 2, idx1, idx0 + 3, idx0 + 2)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  return geo
}

/**
 * Builds a precision flat circular orbital band for the Armillary Counter-Vortex mode.
 */
function createArmillaryRingGeometry(innerR: number, outerR: number, segments = 96): THREE.BufferGeometry {
  const geo = new THREE.RingGeometry(innerR, outerR, segments, 1)
  geo.rotateX(-Math.PI / 2)
  // Remap UVs cleanly: u = angle [0..1], v = radial [0..1]
  const pos = geo.getAttribute('position')
  const uv = geo.getAttribute('uv')
  const span = Math.max(0.001, outerR - innerR)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const r = Math.hypot(x, z)
    const ang = (Math.atan2(z, x) + Math.PI) / (Math.PI * 2)
    uv.setXY(i, ang, THREE.MathUtils.clamp((r - innerR) / span, 0, 1))
  }
  uv.needsUpdate = true
  return geo
}

/**
 * Unified 8-Mode Cinematic Transition 3D FX Master Suite (100% Procedural GPU Shaders):
 *  1. orbital        — 4 HDR 3D spiral silk ribbons + 360 double-helix vortex sparks + base echo
 *  2. phase_burn     — Expanding 3D Fresnel noise energy shell + 420 shedding surface sparks
 *  3. laser_print    — Horizontal holographic LiDAR disk + vertical curtain + apex lock + 320 print rain
 *  4. counter_vortex — 3 tilted counter-rotating armillary rings + axial energy beam + 3 tier lock ripples
 *  5. singularity    — Event horizon core + dual HDR accretion disks + polar jets + supernova shell + 420 starburst
 *  6. constellation  — 40-node golden Fibonacci 3-NN line lattice + node stars + aurora meridian arc + 260 dust
 *  7. cascade        — Rising helical volumetric light mist column + mist pool + 380 fall/updraft particles
 *  8. rift_fold      — Vertical dimensional portal slit + YZ threshold curtain + L1 diamond rings + 240 sparks
 *
 * Each mode owns an independent fade channel so rapid cross-mode interruptions cross-fade
 * out cleanly in <=0.18s with zero visual residue or pops.
 */
export function createShockwaveEffect(): ShockwaveEffect {
  const group = new THREE.Group()
  group.position.set(0, 0.62, 0)

  const uTime = { value: 0.0 }
  const uDpr = { value: Math.min(window.devicePixelRatio || 1, 1.5) }
  const uColor = { value: new THREE.Color('#5CE8FF') }
  const uAccentColor = { value: new THREE.Color('#CBE0FF') }
  const uLightFactor = { value: 0.0 }
  const uRadiusScale = { value: 1.0 }

  // Per-mode progress & independent cross-fade channels
  const uOrbitalProgress = { value: 1.0 }
  const uOrbitalFade = { value: 0.0 }
  const uPhaseActive = { value: 0.0 }
  const uPhaseRadius = { value: 0.0 }
  const uPhaseFade = { value: 0.0 }
  const uLaserActive = { value: 0.0 }
  const uLaserScanY = { value: -1.6 }
  const uLaserApexFlash = { value: 0.0 }
  const uLaserRainActive = { value: 0.0 }
  const uLaserFade = { value: 0.0 }
  const uArmillaryProgress = { value: 1.0 }
  const uArmillaryFade = { value: 0.0 }

  // Mode 5: Singularity uniforms
  const uSingProgress = { value: 1.0 }
  const uSingCharge = { value: 0.0 }
  const uSingBurst = { value: 0.0 }
  const uSingFade = { value: 0.0 }

  // Mode 6: Constellation uniforms
  const uConstGrow = { value: 0.0 }
  const uConstSweepLon = { value: 0.0 }
  const uConstSweepActive = { value: 0.0 }
  const uConstDissolve = { value: 0.0 }
  const uConstFade = { value: 0.0 }

  // Mode 7: Cascade uniforms
  const uCascadeProgress = { value: 1.0 }
  const uCascadeMist = { value: 0.0 }
  const uCascadeRise = { value: 0.0 }
  const uCascadeFade = { value: 0.0 }

  // Mode 8: Rift Fold uniforms
  const uRiftOpen = { value: 0.0 }
  const uRiftClimax = { value: 0.0 }
  const uRiftClose = { value: 0.0 }
  const uRiftFade = { value: 0.0 }

  const disposableGeos: THREE.BufferGeometry[] = []
  const disposableMats: THREE.Material[] = []
  const blendManagedMats: THREE.ShaderMaterial[] = []

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g)
    return g
  }
  const trackMat = <T extends THREE.ShaderMaterial>(m: T): T => {
    disposableMats.push(m)
    blendManagedMats.push(m)
    return m
  }
  const trackNormalMat = <T extends THREE.ShaderMaterial>(m: T): T => {
    disposableMats.push(m)
    return m
  }

  // ===========================================================================
  // MODE 1: ORBITAL VORTEX (4 HDR Silk Ribbons + 360 Double-Helix Sparks + Base Echo)
  // ===========================================================================
  const orbitalGroup = new THREE.Group()
  orbitalGroup.visible = false
  group.add(orbitalGroup)

  const ribbonSpecs: RibbonSpec[] = [
    {
      turns: 1.65,
      startAngle: 0.0,
      handedness: 1,
      radiusMin: 0.65,
      radiusMax: 3.15,
      yStart: -0.75,
      yEnd: 1.55,
      halfWidth: 0.165,
      tiltX: 0.24,
      tiltZ: -0.18,
      phaseOffset: 0.0,
    },
    {
      turns: 1.55,
      startAngle: Math.PI,
      handedness: 1,
      radiusMin: 0.72,
      radiusMax: 3.38,
      yStart: -0.5,
      yEnd: 1.75,
      halfWidth: 0.14,
      tiltX: -0.32,
      tiltZ: 0.22,
      phaseOffset: 1.6,
    },
    {
      turns: 1.4,
      startAngle: Math.PI * 0.5,
      handedness: -1,
      radiusMin: 0.55,
      radiusMax: 2.65,
      yStart: 1.25,
      yEnd: -0.7,
      halfWidth: 0.115,
      tiltX: 0.44,
      tiltZ: 0.34,
      phaseOffset: 3.1,
    },
    {
      turns: 1.75,
      startAngle: Math.PI * 1.5,
      handedness: 1,
      radiusMin: 0.8,
      radiusMax: 2.95,
      yStart: -0.9,
      yEnd: 1.35,
      halfWidth: 0.1,
      tiltX: -0.46,
      tiltZ: -0.28,
      phaseOffset: 4.7,
    },
  ]

  const ribbonGroup = new THREE.Group()
  const ribbonMeshes: THREE.Mesh[] = []
  orbitalGroup.add(ribbonGroup)

  for (let i = 0; i < ribbonSpecs.length; i++) {
    const spec = ribbonSpecs[i]
    const geo = trackGeo(createSilkRibbonGeometry(spec, 96))
    const mat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uProgress: uOrbitalProgress,
          uFade: uOrbitalFade,
          uColor,
          uAccentColor,
          uLightFactor,
          uPhaseLag: { value: i * 0.055 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uProgress;
          uniform float uFade;
          uniform vec3 uColor;
          uniform vec3 uAccentColor;
          uniform float uLightFactor;
          uniform float uPhaseLag;
          varying vec2 vUv;

          void main() {
            if (uFade <= 0.004) discard;
            float p = clamp((uProgress - uPhaseLag) / max(0.25, 1.0 - uPhaseLag), 0.0, 1.0);
            if (p <= 0.004 || p >= 0.996) discard;

            float sweep = smoothstep(0.06, 0.88, p);
            float head = -0.14 + sweep * 1.52;
            float distBehind = head - vUv.x;

            float headGlow = exp(-pow((vUv.x - head) * 13.5, 2.0));
            float tailMask = smoothstep(0.64, 0.0, distBehind) * smoothstep(-0.04, 0.01, distBehind);
            float along = headGlow * 1.2 + tailMask * 0.72;

            float edgeSoft = sin(vUv.y * 3.14159265);
            float silk = pow(max(edgeSoft, 0.0001), 1.6);
            float coreFilament = exp(-pow((vUv.y - 0.5) * 6.5, 2.0));

            float env = smoothstep(0.03, 0.16, p) * (1.0 - smoothstep(0.66, 0.98, p)) * uFade;
            float energy = along * (silk * 0.72 + coreFilament * 0.58) * env;
            if (energy < 0.005) discard;

            // Boosted HDR silk ribbon luminescence (2.6x - 3.6x) for cinematic bloom trails
            vec3 darkCol = mix(uColor, uAccentColor, clamp(headGlow * 0.75 + coreFilament * 0.45, 0.0, 1.0));
            darkCol = min(darkCol * (2.65 + headGlow * 1.1), vec3(5.4));

            // Celadon light-mode: deep celadon ink (#1D423C) + kintsugi pale gold (#B89858) feibai brushstroke
            float feibai = 0.62 + 0.38 * sin(vUv.y * 28.0 + vUv.x * 16.0);
            vec3 celadonInk = vec3(0.015, 0.056, 0.047);
            vec3 kintsugiGold = vec3(0.48, 0.31, 0.095);
            vec3 lightCol = mix(celadonInk, kintsugiGold, clamp(coreFilament * 0.72 + headGlow * 0.45, 0.0, 1.0));

            vec3 finalCol = mix(darkCol, lightCol, uLightFactor);
            float alpha = clamp(
              energy * mix(0.9, 0.72 * feibai, uLightFactor),
              0.0,
              mix(0.95, 0.78, uLightFactor)
            );
            gl_FragColor = vec4(finalCol, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    )
    const mesh = new THREE.Mesh(geo, mat)
    mesh.rotation.x = spec.tiltX
    mesh.rotation.z = spec.tiltZ
    mesh.frustumCulled = false
    ribbonGroup.add(mesh)
    ribbonMeshes.push(mesh)
  }

  // 360-Particle Double-Helix Stardust Vortex
  const VORTEX_COUNT = 360
  const vDummy = new Float32Array(VORTEX_COUNT * 3)
  const vSeed = new Float32Array(VORTEX_COUNT * 4)
  const vMeta = new Float32Array(VORTEX_COUNT * 3)
  for (let i = 0; i < VORTEX_COUNT; i++) {
    const arm = i % 2 === 0 ? 1 : -1
    vSeed[i * 4] = (i / VORTEX_COUNT) * Math.PI * 4 + (arm < 0 ? Math.PI : 0) + seededRand(i, 1) * 0.55
    vSeed[i * 4 + 1] = 1.45 + Math.pow(seededRand(i, 2), 0.78) * 2.55
    vSeed[i * 4 + 2] = (seededRand(i, 3) - 0.42) * 2.1
    vSeed[i * 4 + 3] = seededRand(i, 4)
    vMeta[i * 3] = 0.65 + Math.pow(seededRand(i, 5), 1.6) * 1.18
    vMeta[i * 3 + 1] = seededRand(i, 6) * 0.14
    vMeta[i * 3 + 2] = arm
  }
  const vortexGeo = trackGeo(new THREE.BufferGeometry())
  vortexGeo.setAttribute('position', new THREE.BufferAttribute(vDummy, 3))
  vortexGeo.setAttribute('aSeed', new THREE.BufferAttribute(vSeed, 4))
  vortexGeo.setAttribute('aMeta', new THREE.BufferAttribute(vMeta, 3))

  const vortexMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uProgress: uOrbitalProgress,
        uFade: uOrbitalFade,
        uTime,
        uColor,
        uAccentColor,
        uDpr,
        uLightFactor,
        uRadiusScale,
      },
      vertexShader: `
        attribute vec4 aSeed;
        attribute vec3 aMeta;
        uniform float uProgress;
        uniform float uFade;
        uniform float uTime;
        uniform float uDpr;
        uniform float uRadiusScale;
        varying float vAlpha;
        varying float vTint;

        void main() {
          float delay = aMeta.y;
          float p = clamp((uProgress - delay) / max(0.25, 1.0 - delay), 0.0, 1.0);
          float baseAngle = aSeed.x;
          float maxR = aSeed.y * uRadiusScale;
          float yTarget = aSeed.z * uRadiusScale;
          float role = aSeed.w;

          float outT = smoothstep(0.06, 0.42, p);
          float outEase = 1.0 - pow(max(1.0 - outT, 0.0001), 2.8);
          float retT = smoothstep(0.58, 0.96, p);
          float retEase = retT * retT * (3.0 - 2.0 * retT);

          float r = 0.16 + maxR * outEase;
          float y = yTarget * outEase + sin(uTime * 3.4 + baseAngle * 2.0) * 0.09 * outEase;

          if (role < 0.56) {
            r = mix(r, 0.14, retEase);
            y = mix(y, 0.08, retEase);
          } else {
            r += retEase * 0.95 * uRadiusScale;
            y += retEase * 0.65;
          }

          float e = p * p * (3.0 - 2.0 * p);
          float orbitPhase = e + 0.135 * sin(6.2831853 * e);
          float angle = baseAngle + orbitPhase * 4.4 + aMeta.z * outEase * 0.45;

          vec3 worldP = vec3(cos(angle) * r, y, sin(angle) * r);
          vec4 mv = modelViewMatrix * vec4(worldP, 1.0);

          float twinkle = 0.72 + 0.28 * sin(uTime * 9.0 + baseAngle * 7.0);
          float fadeIn = smoothstep(0.04, 0.16, p);
          float fadeOut = role < 0.56
            ? (1.0 - smoothstep(0.84, 0.99, p))
            : (1.0 - smoothstep(0.62, 0.96, p));
          vAlpha = fadeIn * fadeOut * twinkle * uFade;
          vTint = fract(baseAngle * 0.73 + role * 1.9);

          float sizePx = (22.0 * aMeta.x * uDpr * (0.65 + 0.45 * outEase) * (1.0 - retEase * 0.35)) / max(1.5, -mv.z);
          gl_PointSize = clamp(sizePx, 1.4, 10.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying float vAlpha;
        varying float vTint;

        void main() {
          if (vAlpha <= 0.005) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float r = length(uv);
          if (r > 0.5) discard;
          float core = smoothstep(0.5, 0.06, r);
          vec3 darkCol = min(mix(uColor, uAccentColor, vTint) * 2.35, vec3(4.2));
          vec3 lightCol = mix(vec3(0.015, 0.056, 0.047), vec3(0.48, 0.31, 0.095), vTint);
          vec3 col = mix(darkCol, lightCol, uLightFactor);
          gl_FragColor = vec4(col, core * vAlpha * mix(0.9, 0.68, uLightFactor));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  const vortexPoints = new THREE.Points(vortexGeo, vortexMat)
  vortexPoints.frustumCulled = false
  orbitalGroup.add(vortexPoints)

  // Base gravity lock-in echo ring for Orbital mode
  const ringGeo = trackGeo(new THREE.PlaneGeometry(8.6, 8.6, 1, 1))
  ringGeo.rotateX(-Math.PI / 2)
  const orbitalRingMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uProgress: uOrbitalProgress,
        uFade: uOrbitalFade,
        uColor,
        uAccentColor,
        uLightFactor,
      },
      vertexShader: `
        varying vec2 vLocal;
        void main() {
          vLocal = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uProgress;
        uniform float uFade;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying vec2 vLocal;

        void main() {
          if (uFade <= 0.004 || uProgress <= 0.01 || uProgress >= 0.995) discard;
          float r = length(vLocal) / 4.1;

          float pA = clamp((uProgress - 0.10) / 0.36, 0.0, 1.0);
          float eA = 1.0 - pow(max(1.0 - pA, 0.0001), 2.5);
          float fA = 0.08 + eA * 0.88;
          float wA = exp(-pow((r - fA) * 24.0, 2.0)) * smoothstep(0.0, 0.14, pA) * (1.0 - smoothstep(0.45, 1.0, pA)) * 0.6;

          float pB = clamp((uProgress - 0.58) / 0.40, 0.0, 1.0);
          float eB = 1.0 - pow(max(1.0 - pB, 0.0001), 2.8);
          float fB = 0.06 + eB * 0.92;
          float bandB = exp(-pow((r - fB) * 26.0, 2.0));
          float echoB = exp(-pow((r - (fB - 0.085)) * 18.0, 2.0)) * 0.4;
          float wB = (bandB + echoB) * smoothstep(0.0, 0.12, pB) * (1.0 - smoothstep(0.52, 1.0, pB)) * 0.95;

          float intensity = (wA + wB) * uFade;
          if (intensity < 0.004) discard;
          vec3 darkCol = min(mix(uColor, uAccentColor, 0.35) * 2.2, vec3(3.6));
          vec3 lightCol = vec3(0.025, 0.075, 0.065);
          vec3 col = mix(darkCol, lightCol, uLightFactor);
          gl_FragColor = vec4(col, clamp(intensity * mix(0.8, 0.48, uLightFactor), 0.0, 0.85));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  )
  const orbitalRingBase = new THREE.Mesh(ringGeo, orbitalRingMat)
  orbitalRingBase.position.y = -0.35
  orbitalGroup.add(orbitalRingBase)

  // ===========================================================================
  // MODE 2: PHASE EROSION (Fresnel Noise Energy Shell Sphere + 420 Shedding Sparks)
  // ===========================================================================
  const phaseGroup = new THREE.Group()
  // World center (0, 0.55, 0) === exact match with petal shader vMorphWorldPos - vec3(0, 0.55, 0)
  phaseGroup.position.set(0, -0.07, 0)
  phaseGroup.visible = false
  group.add(phaseGroup)

  const phaseShellGeo = trackGeo(new THREE.SphereGeometry(1.0, 44, 32))
  const phaseShellMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uActive: uPhaseActive,
        uFade: uPhaseFade,
        uColor,
        uAccentColor,
        uLightFactor,
      },
      vertexShader: `
        varying vec3 vNorm;
        varying vec3 vViewPos;
        varying vec3 vObjPos;
        void main() {
          vObjPos = position;
          vNorm = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uActive;
        uniform float uFade;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying vec3 vNorm;
        varying vec3 vViewPos;
        varying vec3 vObjPos;

        void main() {
          float eff = uActive * uFade;
          if (eff <= 0.004) discard;
          vec3 n = normalize(vNorm + vec3(0.0, 0.0, 1e-6));
          vec3 v = normalize(vViewPos + vec3(0.0, 0.0, 1e-6));
          float ndv = clamp(abs(dot(n, v)), 0.0, 1.0);
          float fresnel = pow(max(1.0 - ndv, 0.0001), 2.15);

          // Organic 3D trigonometric energy crackle veins crawling across the expanding shell
          float nA = sin(vObjPos.x * 7.5 + uTime * 3.4) * cos(vObjPos.y * 6.5 - uTime * 2.6) * sin(vObjPos.z * 7.5 + uTime * 2.2);
          float nB = cos(vObjPos.x * 13.0 - uTime * 4.2 + vObjPos.z * 9.0);
          float crack = smoothstep(0.32, 0.88, abs(nA * 0.72 + nB * 0.32));

          float mask = (fresnel * 0.92 + crack * fresnel * 0.85 + crack * 0.14) * eff;
          if (mask < 0.006) discard;

          vec3 darkCol = min(mix(uColor, uAccentColor, crack * 0.65 + fresnel * 0.35) * 3.1, vec3(5.2));
          vec3 celadonInk = vec3(0.04, 0.12, 0.10);
          vec3 kintsugiGold = vec3(0.68, 0.48, 0.16);
          vec3 lightCol = mix(celadonInk, kintsugiGold, clamp(crack * 0.8 + fresnel * 0.3, 0.0, 1.0));

          vec3 col = mix(darkCol, lightCol, uLightFactor);
          float alpha = clamp(mask * mix(0.62, 0.42, uLightFactor), 0.0, mix(0.76, 0.5, uLightFactor));
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  )
  const phaseShellMesh = new THREE.Mesh(phaseShellGeo, phaseShellMat)
  phaseShellMesh.frustumCulled = false
  phaseGroup.add(phaseShellMesh)

  // 420 Shedding Surface Sparks peeling off the expanding phase-erosion shell
  const PHASE_SPARK_COUNT = 420
  const psDummy = new Float32Array(PHASE_SPARK_COUNT * 3)
  const psDir = new Float32Array(PHASE_SPARK_COUNT * 3)
  const psMeta = new Float32Array(PHASE_SPARK_COUNT * 4) // [triggerR, speed, size, phase]
  for (let i = 0; i < PHASE_SPARK_COUNT; i++) {
    const u = seededRand(i, 31) * 2 - 1
    const th = seededRand(i, 32) * Math.PI * 2
    const sPhi = Math.sqrt(Math.max(0, 1 - u * u))
    psDir[i * 3] = sPhi * Math.cos(th)
    psDir[i * 3 + 1] = u * 0.85 + 0.1
    psDir[i * 3 + 2] = sPhi * Math.sin(th)

    psMeta[i * 4] = 0.25 + seededRand(i, 33) * 3.1
    psMeta[i * 4 + 1] = 0.75 + seededRand(i, 34) * 1.4
    psMeta[i * 4 + 2] = 0.65 + Math.pow(seededRand(i, 35), 1.6) * 1.35
    psMeta[i * 4 + 3] = seededRand(i, 36) * Math.PI * 2
  }
  const phaseSparksGeo = trackGeo(new THREE.BufferGeometry())
  phaseSparksGeo.setAttribute('position', new THREE.BufferAttribute(psDummy, 3))
  phaseSparksGeo.setAttribute('aDir', new THREE.BufferAttribute(psDir, 3))
  phaseSparksGeo.setAttribute('aMeta', new THREE.BufferAttribute(psMeta, 4))

  const phaseSparksMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uRadius: uPhaseRadius,
        uActive: uPhaseActive,
        uFade: uPhaseFade,
        uColor,
        uAccentColor,
        uDpr,
        uLightFactor,
      },
      vertexShader: `
        attribute vec3 aDir;
        attribute vec4 aMeta;
        uniform float uTime;
        uniform float uRadius;
        uniform float uActive;
        uniform float uFade;
        uniform float uDpr;
        varying float vAlpha;
        varying float vHot;

        void main() {
          float triggerR = aMeta.x;
          float age = clamp((uRadius - triggerR) / 1.45, 0.0, 1.0);
          float born = step(triggerR, uRadius);

          // Curl outward & gently buoy upward as sparks peel off the incandescent phase boundary
          float curl = age * 0.85 * aMeta.y;
          float cs = cos(curl);
          float sn = sin(curl);
          vec3 d = vec3(aDir.x * cs - aDir.z * sn, aDir.y + age * 0.42, aDir.x * sn + aDir.z * cs);
          float dist = triggerR + age * (0.9 + aMeta.y * 0.75);
          vec3 p = d * dist;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float twinkle = 0.68 + 0.32 * sin(uTime * 14.0 + aMeta.w * 5.0);
          float env = smoothstep(0.0, 0.14, age) * (1.0 - smoothstep(0.32, 1.0, age));
          vAlpha = born * env * twinkle * uActive * uFade;
          vHot = 1.0 - age;

          float px = (22.0 * aMeta.z * uDpr * (1.0 - age * 0.55)) / max(1.4, -mv.z);
          gl_PointSize = clamp(px, 1.3, 10.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying float vAlpha;
        varying float vHot;

        void main() {
          if (vAlpha <= 0.005) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float r = length(uv);
          if (r > 0.5) discard;
          float core = smoothstep(0.5, 0.05, r);
          vec3 darkCol = min(mix(uColor, uAccentColor, vHot) * (2.5 + vHot * 1.6), vec3(5.2));
          vec3 lightCol = mix(vec3(0.02, 0.07, 0.06), vec3(0.58, 0.38, 0.12), vHot);
          vec3 col = mix(darkCol, lightCol, uLightFactor);
          gl_FragColor = vec4(col, core * vAlpha * mix(0.92, 0.72, uLightFactor));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  const phaseSparks = new THREE.Points(phaseSparksGeo, phaseSparksMat)
  phaseSparks.frustumCulled = false
  phaseGroup.add(phaseSparks)

  // ===========================================================================
  // MODE 3: LIDAR LASER PRINT (Holographic Disk + Calibrated Ring + Vertical Curtain + Print Rain)
  // ===========================================================================
  const laserGroup = new THREE.Group()
  // Offset -0.62 so child local Y equals exact world Y (matching uScanY in floraMaterials.ts!)
  laserGroup.position.set(0, -0.62, 0)
  laserGroup.visible = false
  group.add(laserGroup)

  const scanHeadGroup = new THREE.Group()
  laserGroup.add(scanHeadGroup)

  const laserDiskGeo = trackGeo(new THREE.PlaneGeometry(5.8, 5.8, 1, 1))
  laserDiskGeo.rotateX(-Math.PI / 2)
  const laserDiskMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uActive: uLaserActive,
        uFade: uLaserFade,
        uColor,
        uAccentColor,
        uLightFactor,
      },
      vertexShader: `
        varying vec2 vLocal;
        void main() {
          vLocal = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uActive;
        uniform float uFade;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying vec2 vLocal;

        void main() {
          float eff = uActive * uFade;
          if (eff <= 0.004) discard;
          float r = length(vLocal);
          if (r > 2.86) discard;

          // Precision outer calibrated laser ring + graduated angular reticle ticks
          float outerRing = exp(-pow((r - 2.66) * 28.0, 2.0));
          float innerRing = exp(-pow((r - 1.85) * 24.0, 2.0)) * 0.45;
          float coreRing = exp(-pow((r - 0.95) * 22.0, 2.0)) * 0.28;

          float ang = atan(vLocal.y, vLocal.x + 1e-6);
          float ticks = smoothstep(0.86, 0.99, abs(sin(ang * 36.0))) * exp(-pow((r - 2.52) * 14.0, 2.0));
          float radialSweep = smoothstep(0.65, 1.0, cos(ang * 2.0 - uTime * 6.5)) * smoothstep(2.7, 0.2, r) * 0.22;
          float subtlePlane = smoothstep(2.68, 0.4, r) * 0.095;

          float energy = (outerRing * 1.35 + innerRing + coreRing + ticks * 0.95 + radialSweep + subtlePlane) * eff;
          if (energy < 0.004) discard;

          vec3 darkCol = min(mix(uColor, uAccentColor, outerRing * 0.65 + ticks * 0.35) * 3.4, vec3(5.6));
          vec3 lightCol = mix(vec3(0.025, 0.09, 0.078), vec3(0.56, 0.38, 0.12), outerRing * 0.45);
          vec3 col = mix(darkCol, lightCol, uLightFactor);
          float alpha = clamp(energy * mix(0.88, 0.62, uLightFactor), 0.0, mix(0.95, 0.72, uLightFactor));
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  )
  const laserDiskMesh = new THREE.Mesh(laserDiskGeo, laserDiskMat)
  laserDiskMesh.frustumCulled = false
  scanHeadGroup.add(laserDiskMesh)

  // Translucent vertical light curtain grid cylinder surrounding the active laser scan plane
  const curtainGeo = trackGeo(new THREE.CylinderGeometry(2.66, 2.66, 1.25, 64, 1, true))
  const curtainMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uActive: uLaserActive,
        uFade: uLaserFade,
        uColor,
        uAccentColor,
        uLightFactor,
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
        uniform float uActive;
        uniform float uFade;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying vec2 vUv;

        void main() {
          float eff = uActive * uFade;
          if (eff <= 0.004) discard;
          float vDist = abs(vUv.y - 0.5) * 2.0;
          float vFalloff = exp(-vDist * 4.2) * (1.0 - smoothstep(0.75, 1.0, vDist));
          float verticalRibs = 0.25 + 0.75 * smoothstep(0.82, 0.99, abs(sin(vUv.x * 3.14159265 * 48.0)));
          float horizScan = 0.65 + 0.35 * sin(vUv.y * 42.0 - uTime * 10.0);
          float energy = vFalloff * verticalRibs * horizScan * eff * 0.42;
          if (energy < 0.004) discard;
          vec3 darkCol = min(mix(uColor, uAccentColor, 0.35) * 2.4, vec3(3.8));
          vec3 lightCol = vec3(0.03, 0.1, 0.085);
          vec3 col = mix(darkCol, lightCol, uLightFactor);
          gl_FragColor = vec4(col, clamp(energy * mix(0.7, 0.38, uLightFactor), 0.0, 0.65));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  )
  const curtainMesh = new THREE.Mesh(curtainGeo, curtainMat)
  curtainMesh.frustumCulled = false
  scanHeadGroup.add(curtainMesh)

  // Apex phase-lock sharp contracting flash ring at y = +2.4
  const apexRingMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uApex: uLaserApexFlash,
        uFade: uLaserFade,
        uColor,
        uAccentColor,
        uLightFactor,
      },
      vertexShader: `
        varying vec2 vLocal;
        void main() {
          vLocal = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uApex;
        uniform float uFade;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying vec2 vLocal;

        void main() {
          float eff = uApex * uFade;
          if (eff <= 0.004) discard;
          float r = length(vLocal) / 2.85;
          float targetR = mix(0.95, 0.08, 1.0 - uApex);
          float ring = exp(-pow((r - targetR) * 26.0, 2.0));
          float energy = ring * eff;
          if (energy < 0.005) discard;
          vec3 darkCol = min(uAccentColor * 4.2, vec3(6.2));
          vec3 lightCol = vec3(0.55, 0.38, 0.12);
          gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), clamp(energy * 0.9, 0.0, 0.95));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  )
  const apexRingMesh = new THREE.Mesh(laserDiskGeo, apexRingMat)
  apexRingMesh.position.y = 2.38
  apexRingMesh.frustumCulled = false
  laserGroup.add(apexRingMesh)

  // 320 Downward 3D-Print Micro-Spark Rain Particles
  const RAIN_COUNT = 320
  const rDummy = new Float32Array(RAIN_COUNT * 3)
  const rSeed = new Float32Array(RAIN_COUNT * 4) // [angle, radius, fallSpeed, phase]
  for (let i = 0; i < RAIN_COUNT; i++) {
    rSeed[i * 4] = seededRand(i, 61) * Math.PI * 2
    rSeed[i * 4 + 1] = 0.24 + Math.pow(seededRand(i, 62), 0.7) * 2.25
    rSeed[i * 4 + 2] = 0.75 + seededRand(i, 63) * 1.15
    rSeed[i * 4 + 3] = seededRand(i, 64)
  }
  const rainGeo = trackGeo(new THREE.BufferGeometry())
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rDummy, 3))
  rainGeo.setAttribute('aSeed', new THREE.BufferAttribute(rSeed, 4))

  const rainMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uScanY: uLaserScanY,
        uRainActive: uLaserRainActive,
        uFade: uLaserFade,
        uColor,
        uAccentColor,
        uDpr,
        uLightFactor,
      },
      vertexShader: `
        attribute vec4 aSeed;
        uniform float uTime;
        uniform float uScanY;
        uniform float uRainActive;
        uniform float uFade;
        uniform float uDpr;
        varying float vAlpha;
        varying float vSpark;

        void main() {
          float cycle = fract(aSeed.w + uTime * aSeed.z * 1.35);
          float drop = cycle * 1.45;
          float ang = aSeed.x + uTime * 0.35;
          vec3 p = vec3(cos(ang) * aSeed.y, uScanY - drop, sin(ang) * aSeed.y);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);

          float env = smoothstep(0.0, 0.1, cycle) * (1.0 - smoothstep(0.35, 1.0, cycle));
          vAlpha = env * uRainActive * uFade;
          vSpark = 1.0 - cycle;

          float px = (17.5 * uDpr * (0.55 + 0.55 * vSpark)) / max(1.4, -mv.z);
          gl_PointSize = clamp(px, 1.3, 8.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying float vAlpha;
        varying float vSpark;

        void main() {
          if (vAlpha <= 0.005) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float r = length(uv);
          if (r > 0.5) discard;
          float core = smoothstep(0.5, 0.05, r);
          vec3 darkCol = min(mix(uColor, uAccentColor, vSpark) * 2.8, vec3(4.8));
          vec3 lightCol = mix(vec3(0.02, 0.08, 0.07), vec3(0.55, 0.36, 0.12), vSpark);
          gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), core * vAlpha * mix(0.88, 0.62, uLightFactor));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  const rainPoints = new THREE.Points(rainGeo, rainMat)
  rainPoints.frustumCulled = false
  laserGroup.add(rainPoints)

  // ===========================================================================
  // MODE 4: ARMILLARY COUNTER-VORTEX (3 Tilted HDR Rings + Axial Energy Beam + 3 Tier Ripples)
  // ===========================================================================
  const armillaryGroup = new THREE.Group()
  armillaryGroup.visible = false
  group.add(armillaryGroup)

  const armillaryConfigs = [
    { y: 0.92, innerR: 1.72, outerR: 1.94, tiltX: 0.24, tiltZ: -0.18, dir: 1, speed: 3.8 },
    { y: 0.08, innerR: 2.34, outerR: 2.58, tiltX: -0.18, tiltZ: 0.22, dir: -1, speed: 4.4 },
    { y: -0.58, innerR: 2.82, outerR: 3.08, tiltX: 0.26, tiltZ: 0.16, dir: 1, speed: 3.6 },
  ]
  const armillaryRingMeshes: THREE.Mesh[] = []

  for (let i = 0; i < armillaryConfigs.length; i++) {
    const cfg = armillaryConfigs[i]
    const geo = trackGeo(createArmillaryRingGeometry(cfg.innerR, cfg.outerR, 96))
    const mat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uProgress: uArmillaryProgress,
          uFade: uArmillaryFade,
          uTime,
          uColor,
          uAccentColor,
          uLightFactor,
          uTierIdx: { value: i },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uProgress;
          uniform float uFade;
          uniform float uTime;
          uniform vec3 uColor;
          uniform vec3 uAccentColor;
          uniform float uLightFactor;
          uniform float uTierIdx;
          varying vec2 vUv;

          void main() {
            if (uFade <= 0.004 || uProgress >= 0.995) discard;
            // Precision armillary band + bright central filament + calibrated arc pulses
            float radial = sin(vUv.y * 3.14159265);
            float core = exp(-pow((vUv.y - 0.5) * 7.5, 2.0));
            float arc = 0.42 + 0.58 * pow(max(sin(vUv.x * 6.2831853 * 2.0 + uTierIdx * 1.4 - uTime * 3.5) * 0.5 + 0.5, 0.0001), 1.6);
            float ticks = smoothstep(0.84, 0.99, abs(sin(vUv.x * 3.14159265 * 48.0))) * 0.55;

            float env = smoothstep(0.02, 0.18, uProgress) * (1.0 - smoothstep(0.68 + uTierIdx * 0.07, 0.96, uProgress)) * uFade;
            float energy = (radial * 0.55 + core * 1.15 + ticks) * arc * env;
            if (energy < 0.005) discard;

            vec3 darkCol = min(mix(uColor, uAccentColor, core * 0.65) * 3.2, vec3(5.4));
            vec3 lightCol = mix(vec3(0.02, 0.08, 0.07), vec3(0.55, 0.36, 0.11), core * 0.65);
            gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), clamp(energy * mix(0.9, 0.65, uLightFactor), 0.0, 0.92));
          }
        `,
        transparent: true,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    )
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.y = cfg.y
    mesh.rotation.x = cfg.tiltX
    mesh.rotation.z = cfg.tiltZ
    mesh.frustumCulled = false
    armillaryGroup.add(mesh)
    armillaryRingMeshes.push(mesh)
  }

  // Central Vertical Axial Energy Beam
  const beamGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.22, 4.4, 24, 1, true))
  const beamMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uProgress: uArmillaryProgress,
        uFade: uArmillaryFade,
        uTime,
        uColor,
        uAccentColor,
        uLightFactor,
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNorm;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vNorm = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uProgress;
        uniform float uFade;
        uniform float uTime;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying vec2 vUv;
        varying vec3 vNorm;
        varying vec3 vViewPos;

        void main() {
          if (uFade <= 0.004 || uProgress >= 0.995) discard;
          vec3 n = normalize(vNorm + vec3(0.0, 0.0, 1e-6));
          vec3 v = normalize(vViewPos + vec3(0.0, 0.0, 1e-6));
          float core = pow(clamp(abs(dot(n, v)), 0.0, 1.0), 1.4);
          float vFade = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.78, 1.0, vUv.y));
          float helix = 0.65 + 0.35 * sin(vUv.y * 18.0 + vUv.x * 12.566 - uTime * 8.0);
          float env = smoothstep(0.04, 0.22, uProgress) * (1.0 - smoothstep(0.65, 0.95, uProgress)) * uFade;
          float energy = core * vFade * helix * env;
          if (energy < 0.005) discard;
          vec3 darkCol = min(mix(uColor, uAccentColor, 0.55) * 2.8, vec3(4.6));
          vec3 lightCol = vec3(0.48, 0.33, 0.11);
          gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), clamp(energy * mix(0.68, 0.42, uLightFactor), 0.0, 0.75));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  )
  const beamMesh = new THREE.Mesh(beamGeo, beamMat)
  beamMesh.position.y = 0.1
  beamMesh.frustumCulled = false
  armillaryGroup.add(beamMesh)

  // 3 Pre-allocated Tier Lock-In Echo Ripples
  interface EchoRipple {
    mesh: THREE.Mesh
    uP: { value: number }
    active: boolean
    elapsed: number
  }
  const echoRipples: EchoRipple[] = []
  for (let i = 0; i < 3; i++) {
    const uP = { value: 1.0 }
    const mat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uP,
          uFade: uArmillaryFade,
          uColor,
          uAccentColor,
          uLightFactor,
        },
        vertexShader: `
          varying vec2 vLocal;
          void main() {
            vLocal = position.xz;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uP;
          uniform float uFade;
          uniform vec3 uColor;
          uniform vec3 uAccentColor;
          uniform float uLightFactor;
          varying vec2 vLocal;
          void main() {
            if (uFade <= 0.004 || uP >= 0.995 || uP <= 0.001) discard;
            float r = length(vLocal) / 3.8;
            float ease = 1.0 - pow(max(1.0 - uP, 0.0001), 2.6);
            float front = 0.08 + ease * 0.88;
            float band = exp(-pow((r - front) * 25.0, 2.0));
            float env = smoothstep(0.0, 0.1, uP) * (1.0 - smoothstep(0.45, 1.0, uP)) * uFade;
            float energy = band * env;
            if (energy < 0.005) discard;
            vec3 darkCol = min(mix(uColor, uAccentColor, 0.5) * 3.0, vec3(4.8));
            vec3 lightCol = vec3(0.04, 0.12, 0.10);
            gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), clamp(energy * mix(0.85, 0.52, uLightFactor), 0.0, 0.9));
          }
        `,
        transparent: true,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    )
    const mesh = new THREE.Mesh(ringGeo, mat)
    mesh.visible = false
    mesh.frustumCulled = false
    armillaryGroup.add(mesh)
    echoRipples.push({ mesh, uP, active: false, elapsed: 0 })
  }

  // ===========================================================================
  // MODE 5: SINGULARITY SUPERNOVA (Event Horizon + Dual Accretion Disks + Polar Jets + Shell + 420 Starburst)
  // ===========================================================================
  const singularityGroup = new THREE.Group()
  singularityGroup.position.set(0, -0.07, 0) // Exact flower heart (0, 0.55, 0) in world space
  singularityGroup.visible = false
  group.add(singularityGroup)

  const singTiltGroup = new THREE.Group()
  singTiltGroup.rotation.set(0.32, 0, -0.22)
  singularityGroup.add(singTiltGroup)

  // 5A. Obsidian Event Horizon Core with blazing Fresnel Photon Sphere (always NormalBlending!)
  const eventHorizonGeo = trackGeo(new THREE.IcosahedronGeometry(0.45, 3))
  const eventHorizonMat = trackNormalMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uProgress: uSingProgress,
        uCharge: uSingCharge,
        uFade: uSingFade,
        uColor,
        uAccentColor,
        uLightFactor,
      },
      vertexShader: `
        varying vec3 vNorm;
        varying vec3 vViewPos;
        void main() {
          vNorm = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uProgress;
        uniform float uCharge;
        uniform float uFade;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying vec3 vNorm;
        varying vec3 vViewPos;

        void main() {
          float vis = smoothstep(0.01, 0.08, uProgress) * (1.0 - smoothstep(0.455, 0.54, uProgress)) * uFade;
          if (vis <= 0.005) discard;

          vec3 n = normalize(vNorm + vec3(0.0, 0.0, 1e-6));
          vec3 v = normalize(vViewPos + vec3(0.0, 0.0, 1e-6));
          float ndv = clamp(abs(dot(n, v)), 0.0, 1.0);
          float rim = pow(max(1.0 - ndv, 0.0001), 2.35);
          float pulse = 0.85 + 0.15 * sin(uTime * 18.0);

          // Dark mode: deep obsidian black hole center + intense photon sphere rim
          vec3 darkCore = vec3(0.004, 0.005, 0.008);
          vec3 darkRim = min(mix(uColor, uAccentColor, 0.55 + uCharge * 0.45) * (2.6 + uCharge * 3.2) * pulse, vec3(6.4));
          vec3 darkCol = mix(darkCore, darkRim, smoothstep(0.18, 0.92, rim));

          // Celadon light mode: deep ink-jade pearl condensing warm kintsugi gold aura
          vec3 lightCore = vec3(0.016, 0.048, 0.040);
          vec3 lightRim = vec3(0.66, 0.48, 0.16);
          vec3 lightCol = mix(lightCore, lightRim, smoothstep(0.25, 0.95, rim));

          vec3 col = mix(darkCol, lightCol, uLightFactor);
          float alpha = clamp(vis * (0.94 - ndv * 0.04), 0.0, 0.96);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.FrontSide,
      blending: THREE.NormalBlending,
    }),
  )
  const eventHorizonMesh = new THREE.Mesh(eventHorizonGeo, eventHorizonMat)
  eventHorizonMesh.frustumCulled = false
  singularityGroup.add(eventHorizonMesh)

  // 5B. High-Speed Relativistic HDR Accretion Disk + Perpendicular Gravitational-Lens Halo
  const accretionGeo = trackGeo(new THREE.PlaneGeometry(5.6, 5.6, 1, 1))
  accretionGeo.rotateX(-Math.PI / 2)
  const accretionMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uProgress: uSingProgress,
        uCharge: uSingCharge,
        uFade: uSingFade,
        uColor,
        uAccentColor,
        uLightFactor,
      },
      vertexShader: `
        varying vec2 vLocal;
        void main() {
          vLocal = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uProgress;
        uniform float uCharge;
        uniform float uFade;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying vec2 vLocal;

        void main() {
          float env = smoothstep(0.02, 0.14, uProgress) * (1.0 - smoothstep(0.46, 0.62, uProgress)) * uFade;
          if (env <= 0.004) discard;
          float r = length(vLocal) / 2.75;
          if (r < 0.06 || r > 1.0) discard;

          float ang = atan(vLocal.y, vLocal.x + 1e-6);
          float swirlA = sin(ang * 3.0 + r * 15.0 - uTime * 9.5) * 0.5 + 0.5;
          float swirlB = cos(ang * 5.0 - r * 22.0 + uTime * 13.0) * 0.5 + 0.5;
          float bands = pow(max(swirlA * 0.62 + swirlB * 0.38, 0.0001), 1.35);

          float photonRing = exp(-pow((r - 0.185) * 26.0, 2.0)) * (1.45 + uCharge * 1.3);
          float innerDisk = exp(-pow((r - 0.36) * 5.4, 2.0)) * (0.55 + bands * 0.85);
          float outerHalo = smoothstep(1.0, 0.28, r) * smoothstep(0.12, 0.24, r) * bands * 0.45;
          float energy = (photonRing + innerDisk + outerHalo) * env;
          if (energy < 0.006) discard;

          vec3 darkCol = min(mix(uColor, uAccentColor, clamp(photonRing * 0.55 + uCharge * 0.45, 0.0, 1.0)) * (2.6 + uCharge * 1.4), vec3(5.8));
          vec3 celadonInk = vec3(0.018, 0.058, 0.048);
          vec3 kintsugiGold = vec3(0.58, 0.40, 0.12);
          vec3 lightCol = mix(celadonInk, kintsugiGold, clamp(photonRing * 0.65 + uCharge * 0.35, 0.0, 1.0));

          gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), clamp(energy * mix(0.88, 0.66, uLightFactor), 0.0, mix(0.95, 0.74, uLightFactor)));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  )
  const accretionDiskMesh = new THREE.Mesh(accretionGeo, accretionMat)
  accretionDiskMesh.frustumCulled = false
  singTiltGroup.add(accretionDiskMesh)

  const accretionLensMesh = new THREE.Mesh(accretionGeo, accretionMat)
  accretionLensMesh.rotation.set(Math.PI * 0.44, 0.3, 0.15)
  accretionLensMesh.scale.setScalar(0.68)
  accretionLensMesh.frustumCulled = false
  singTiltGroup.add(accretionLensMesh)

  // 5C. Relativistic Polar Energy Jets
  const polarJetGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 5.4, 18, 1, true))
  const polarJetMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uProgress: uSingProgress,
        uCharge: uSingCharge,
        uFade: uSingFade,
        uColor,
        uAccentColor,
        uLightFactor,
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNorm;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vNorm = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uProgress;
        uniform float uCharge;
        uniform float uFade;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying vec2 vUv;
        varying vec3 vNorm;
        varying vec3 vViewPos;

        void main() {
          float env = smoothstep(0.06, 0.22, uProgress) * (1.0 - smoothstep(0.46, 0.60, uProgress)) * uFade;
          if (env <= 0.004) discard;
          vec3 n = normalize(vNorm + vec3(0.0, 0.0, 1e-6));
          vec3 v = normalize(vViewPos + vec3(0.0, 0.0, 1e-6));
          float core = pow(max(abs(dot(n, v)), 0.0001), 1.6);
          float distFromCenter = abs(vUv.y - 0.5) * 2.0;
          float axial = smoothstep(0.06, 0.24, distFromCenter) * (1.0 - smoothstep(0.42, 1.0, distFromCenter));
          float flow = 0.6 + 0.4 * sin(distFromCenter * 22.0 - uTime * 16.0);
          float energy = core * axial * flow * (0.85 + uCharge * 0.9) * env;
          if (energy < 0.005) discard;
          vec3 darkCol = min(mix(uColor, uAccentColor, 0.6) * 3.1, vec3(5.2));
          vec3 lightCol = vec3(0.52, 0.36, 0.12);
          gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), clamp(energy * mix(0.82, 0.52, uLightFactor), 0.0, 0.88));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  )
  const polarJetMesh = new THREE.Mesh(polarJetGeo, polarJetMat)
  polarJetMesh.frustumCulled = false
  singTiltGroup.add(polarJetMesh)

  // 5D. Supernova Spherical Blast Shockwave Shell (erupts at t=0.78s)
  const supernovaShellGeo = trackGeo(new THREE.IcosahedronGeometry(1.0, 3))
  const supernovaShellMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uBurst: uSingBurst,
        uFade: uSingFade,
        uColor,
        uAccentColor,
        uLightFactor,
      },
      vertexShader: `
        varying vec3 vNorm;
        varying vec3 vViewPos;
        varying vec3 vObjPos;
        void main() {
          vObjPos = position;
          vNorm = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uBurst;
        uniform float uFade;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying vec3 vNorm;
        varying vec3 vViewPos;
        varying vec3 vObjPos;

        void main() {
          float env = smoothstep(0.0, 0.08, uBurst) * (1.0 - smoothstep(0.28, 1.0, uBurst)) * uFade;
          if (env <= 0.004) discard;
          vec3 n = normalize(vNorm + vec3(0.0, 0.0, 1e-6));
          vec3 v = normalize(vViewPos + vec3(0.0, 0.0, 1e-6));
          float fresnel = pow(max(1.0 - clamp(abs(dot(n, v)), 0.0, 1.0), 0.0001), 2.3);
          float fil = 0.65 + 0.35 * sin(vObjPos.x * 10.0 + vObjPos.y * 10.0 - uTime * 7.0);
          float mask = fresnel * fil * env;
          if (mask < 0.005) discard;
          vec3 darkCol = min(mix(uAccentColor, uColor, uBurst) * 3.6, vec3(6.0));
          vec3 lightCol = mix(vec3(0.58, 0.40, 0.13), vec3(0.03, 0.10, 0.085), uBurst);
          gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), clamp(mask * mix(0.85, 0.48, uLightFactor), 0.0, 0.9));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  )
  const supernovaShellMesh = new THREE.Mesh(supernovaShellGeo, supernovaShellMat)
  supernovaShellMesh.frustumCulled = false
  singularityGroup.add(supernovaShellMesh)

  // 5E. 420 High-Velocity Inhale-then-Supernova Radial Starburst Particles
  const SING_PARTICLE_COUNT = 420
  const spDummy = new Float32Array(SING_PARTICLE_COUNT * 3)
  const spDir = new Float32Array(SING_PARTICLE_COUNT * 3)
  const spMeta = new Float32Array(SING_PARTICLE_COUNT * 4) // [speed, size, delay, phase]
  for (let i = 0; i < SING_PARTICLE_COUNT; i++) {
    const u = seededRand(i, 91) * 2 - 1
    const th = seededRand(i, 92) * Math.PI * 2
    const sPhi = Math.sqrt(Math.max(0, 1 - u * u))
    spDir[i * 3] = sPhi * Math.cos(th)
    spDir[i * 3 + 1] = u * 0.92
    spDir[i * 3 + 2] = sPhi * Math.sin(th)
    spMeta[i * 4] = 0.72 + seededRand(i, 93) * 1.15
    spMeta[i * 4 + 1] = 0.65 + Math.pow(seededRand(i, 94), 1.5) * 1.35
    spMeta[i * 4 + 2] = seededRand(i, 95) * 0.09
    spMeta[i * 4 + 3] = seededRand(i, 96) * Math.PI * 2
  }
  const singParticlesGeo = trackGeo(new THREE.BufferGeometry())
  singParticlesGeo.setAttribute('position', new THREE.BufferAttribute(spDummy, 3))
  singParticlesGeo.setAttribute('aDir', new THREE.BufferAttribute(spDir, 3))
  singParticlesGeo.setAttribute('aMeta', new THREE.BufferAttribute(spMeta, 4))

  const singParticlesMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uProgress: uSingProgress,
        uBurst: uSingBurst,
        uFade: uSingFade,
        uColor,
        uAccentColor,
        uDpr,
        uLightFactor,
        uRadiusScale,
      },
      vertexShader: `
        attribute vec3 aDir;
        attribute vec4 aMeta;
        uniform float uTime;
        uniform float uProgress;
        uniform float uBurst;
        uniform float uFade;
        uniform float uDpr;
        uniform float uRadiusScale;
        varying float vAlpha;
        varying float vHot;

        void main() {
          vec3 p;
          float env = 0.0;
          if (uProgress < 0.459) {
            // Phase A/B: spiral inward gravitational suction into event horizon
            float inU = clamp((uProgress - aMeta.z * 0.6) / 0.38, 0.0, 1.0);
            float eIn = pow(max(inU, 0.0001), 1.85);
            float r = mix(3.2 * aMeta.x * uRadiusScale, 0.14, eIn);
            float swirl = eIn * 3.8 + aMeta.w;
            float cs = cos(swirl);
            float sn = sin(swirl);
            vec3 d = vec3(aDir.x * cs - aDir.z * sn, aDir.y * (1.0 - eIn * 0.55), aDir.x * sn + aDir.z * cs);
            p = d * r;
            env = smoothstep(0.0, 0.12, inU) * (1.0 - smoothstep(0.88, 1.0, inU) * 0.5);
            vHot = eIn;
          } else {
            // Phase C: violent radial supernova starburst explosion outward!
            float bU = clamp((uBurst - aMeta.z * 0.45) / max(0.25, 1.0 - aMeta.z * 0.45), 0.0, 1.0);
            float eOut = 1.0 - pow(max(1.0 - bU, 0.0001), 3.1);
            float r = (0.12 + eOut * 4.7 * aMeta.x) * uRadiusScale;
            float twist = eOut * 0.55;
            float cs = cos(twist);
            float sn = sin(twist);
            vec3 d = vec3(aDir.x * cs - aDir.z * sn, aDir.y, aDir.x * sn + aDir.z * cs);
            p = d * r;
            env = smoothstep(0.0, 0.07, bU) * (1.0 - smoothstep(0.38, 1.0, bU));
            vHot = 1.0 - bU * 0.85;
          }

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float twinkle = 0.72 + 0.28 * sin(uTime * 13.0 + aMeta.w * 6.0);
          vAlpha = env * twinkle * uFade;
          float px = (23.0 * aMeta.y * uDpr * (0.55 + 0.55 * vHot)) / max(1.4, -mv.z);
          gl_PointSize = clamp(px, 1.4, 11.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying float vAlpha;
        varying float vHot;

        void main() {
          if (vAlpha <= 0.005) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float r = length(uv);
          if (r > 0.5) discard;
          float core = smoothstep(0.5, 0.05, r);
          vec3 darkCol = min(mix(uColor, uAccentColor, vHot) * (2.6 + vHot * 1.8), vec3(5.6));
          vec3 lightCol = mix(vec3(0.02, 0.07, 0.06), vec3(0.62, 0.43, 0.14), vHot);
          gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), core * vAlpha * mix(0.92, 0.7, uLightFactor));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  const supernovaPoints = new THREE.Points(singParticlesGeo, singParticlesMat)
  supernovaPoints.frustumCulled = false
  singularityGroup.add(supernovaPoints)

  // ===========================================================================
  // MODE 6: CHRONO LATTICE CONSTELLATION (40-Node 3-NN Star Cage + Node Stars + Meridian Aurora + 260 Dust)
  // ===========================================================================
  const constellationGroup = new THREE.Group()
  constellationGroup.position.set(0, -0.07, 0) // World heart (0, 0.55, 0)
  constellationGroup.visible = false
  group.add(constellationGroup)

  const latticeNodes = buildFibonacciLatticeNodes(40, FIBONACCI_LATTICE_RADIUS)
  const edgePairs: Array<[number, number]> = []
  const edgeSeen = new Set<string>()
  for (let i = 0; i < latticeNodes.length; i++) {
    const dists: Array<{ j: number; d2: number }> = []
    for (let j = 0; j < latticeNodes.length; j++) {
      if (i === j) continue
      dists.push({ j, d2: latticeNodes[i].pos.distanceToSquared(latticeNodes[j].pos) })
    }
    dists.sort((a, b) => a.d2 - b.d2)
    for (let k = 0; k < 3; k++) {
      const j = dists[k].j
      const a = Math.min(i, j)
      const b = Math.max(i, j)
      const key = `${a}-${b}`
      if (!edgeSeen.has(key)) {
        edgeSeen.add(key)
        edgePairs.push([a, b])
      }
    }
  }

  // 6A. Glowing 3-NN Constellation LineSegments Cage
  const lineVertCount = edgePairs.length * 2
  const linePos = new Float32Array(lineVertCount * 3)
  const lineEdgeT = new Float32Array(lineVertCount)
  const lineLon = new Float32Array(lineVertCount)
  const lineSeed = new Float32Array(lineVertCount)
  for (let e = 0; e < edgePairs.length; e++) {
    const [ai, bi] = edgePairs[e]
    const na = latticeNodes[ai]
    const nb = latticeNodes[bi]
    const v0 = e * 2
    const v1 = v0 + 1
    linePos[v0 * 3] = na.pos.x
    linePos[v0 * 3 + 1] = na.pos.y
    linePos[v0 * 3 + 2] = na.pos.z
    linePos[v1 * 3] = nb.pos.x
    linePos[v1 * 3 + 1] = nb.pos.y
    linePos[v1 * 3 + 2] = nb.pos.z
    lineEdgeT[v0] = 0
    lineEdgeT[v1] = 1
    lineLon[v0] = na.lon
    lineLon[v1] = nb.lon
    const sd = seededRand(e, 121)
    lineSeed[v0] = sd
    lineSeed[v1] = sd
  }
  const latticeLineGeo = trackGeo(new THREE.BufferGeometry())
  latticeLineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3))
  latticeLineGeo.setAttribute('aEdgeT', new THREE.BufferAttribute(lineEdgeT, 1))
  latticeLineGeo.setAttribute('aLon', new THREE.BufferAttribute(lineLon, 1))
  latticeLineGeo.setAttribute('aSeed', new THREE.BufferAttribute(lineSeed, 1))

  const latticeLineMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uGrow: uConstGrow,
        uSweepLon: uConstSweepLon,
        uSweepActive: uConstSweepActive,
        uDissolve: uConstDissolve,
        uFade: uConstFade,
        uColor,
        uAccentColor,
        uLightFactor,
      },
      vertexShader: `
        attribute float aEdgeT;
        attribute float aLon;
        attribute float aSeed;
        uniform float uGrow;
        uniform float uDissolve;
        varying float vEdgeT;
        varying float vLon;
        varying float vSeed;

        void main() {
          vEdgeT = aEdgeT;
          vLon = aLon;
          vSeed = aSeed;
          float scale = mix(0.28, 1.0, uGrow) + uDissolve * 0.14;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position * scale, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uGrow;
        uniform float uSweepLon;
        uniform float uSweepActive;
        uniform float uDissolve;
        uniform float uFade;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying float vEdgeT;
        varying float vLon;
        varying float vSeed;

        void main() {
          if (uFade <= 0.004 || uGrow <= 0.01) discard;
          // Grow edges from endpoints cleanly during Phase A, shatter into segments during Phase C
          float drawMask = smoothstep(0.0, 0.25, uGrow - abs(vEdgeT - 0.5) * 1.15 * (1.0 - uGrow));
          float shatter = 1.0 - smoothstep(0.0, 0.72, uDissolve - vSeed * 0.32 + abs(vEdgeT - 0.5) * 0.65);
          if (drawMask * shatter <= 0.01) discard;

          // Flowing plasma pulse along each edge + meridian aurora sweep highlight
          float flow = 0.55 + 0.45 * sin(vEdgeT * 10.0 - uTime * 5.2 + vSeed * 6.2831);
          float dLon = mod(uSweepLon - vLon + 6.2831853, 6.2831853);
          float auroraBoost = exp(-dLon * 3.8) * smoothstep(6.28, 6.18, dLon) * uSweepActive;
          float energy = (0.48 * flow + auroraBoost * 1.65) * drawMask * shatter * uFade;
          if (energy <= 0.005) discard;

          vec3 darkCol = min(mix(uColor, uAccentColor, clamp(auroraBoost * 0.85 + 0.25, 0.0, 1.0)) * (2.4 + auroraBoost * 2.1), vec3(5.6));
          vec3 celadonInk = vec3(0.025, 0.088, 0.076);
          vec3 kintsugiGold = vec3(0.62, 0.44, 0.14);
          vec3 lightCol = mix(celadonInk, kintsugiGold, clamp(auroraBoost * 0.9, 0.0, 1.0));

          gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), clamp(energy * mix(0.88, 0.62, uLightFactor), 0.0, 0.92));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  const latticeLines = new THREE.LineSegments(latticeLineGeo, latticeLineMat)
  latticeLines.frustumCulled = false
  constellationGroup.add(latticeLines)

  // 6B. 40 Star Node Anchors lighting up cleanly as the meridian passes
  const nodePos = new Float32Array(latticeNodes.length * 3)
  const nodeLon = new Float32Array(latticeNodes.length)
  for (let i = 0; i < latticeNodes.length; i++) {
    nodePos[i * 3] = latticeNodes[i].pos.x
    nodePos[i * 3 + 1] = latticeNodes[i].pos.y
    nodePos[i * 3 + 2] = latticeNodes[i].pos.z
    nodeLon[i] = latticeNodes[i].lon
  }
  const nodeStarsGeo = trackGeo(new THREE.BufferGeometry())
  nodeStarsGeo.setAttribute('position', new THREE.BufferAttribute(nodePos, 3))
  nodeStarsGeo.setAttribute('aLon', new THREE.BufferAttribute(nodeLon, 1))

  const nodeStarsMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uGrow: uConstGrow,
        uSweepLon: uConstSweepLon,
        uSweepActive: uConstSweepActive,
        uDissolve: uConstDissolve,
        uFade: uConstFade,
        uColor,
        uAccentColor,
        uDpr,
        uLightFactor,
      },
      vertexShader: `
        attribute float aLon;
        uniform float uGrow;
        uniform float uSweepLon;
        uniform float uSweepActive;
        uniform float uDissolve;
        uniform float uFade;
        uniform float uDpr;
        varying float vAlpha;
        varying float vBoost;

        void main() {
          float scale = mix(0.28, 1.0, uGrow);
          vec4 mv = modelViewMatrix * vec4(position * scale, 1.0);
          float dLon = mod(uSweepLon - aLon + 6.2831853, 6.2831853);
          vBoost = exp(-dLon * 4.5) * uSweepActive;
          vAlpha = smoothstep(0.15, 0.9, uGrow) * (1.0 - smoothstep(0.0, 0.7, uDissolve)) * uFade;
          float px = (28.0 + vBoost * 36.0) * uDpr / max(1.5, -mv.z);
          gl_PointSize = clamp(px, 2.0, 18.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying float vAlpha;
        varying float vBoost;

        void main() {
          if (vAlpha <= 0.005) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          // Crisp 4-point star diamond glint
          float r = length(uv);
          if (r > 0.5) discard;
          float core = smoothstep(0.45, 0.04, r);
          float crossStar = exp(-abs(uv.x) * 18.0) * exp(-abs(uv.y) * 5.0) + exp(-abs(uv.y) * 18.0) * exp(-abs(uv.x) * 5.0);
          float mask = clamp(core * 0.85 + crossStar * 0.65, 0.0, 1.0) * vAlpha;
          vec3 darkCol = min(mix(uColor, uAccentColor, 0.4 + vBoost * 0.6) * (2.6 + vBoost * 2.5), vec3(6.0));
          vec3 lightCol = mix(vec3(0.025, 0.09, 0.078), vec3(0.66, 0.46, 0.14), 0.35 + vBoost * 0.65);
          gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), clamp(mask * mix(0.95, 0.72, uLightFactor), 0.0, 0.95));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  const nodeStars = new THREE.Points(nodeStarsGeo, nodeStarsMat)
  nodeStars.frustumCulled = false
  constellationGroup.add(nodeStars)

  // 6C. Sweeping Longitude Aurora Meridian Arc
  const meridianGeo = trackGeo(createMeridianArcGeometry(FIBONACCI_LATTICE_RADIUS + 0.05))
  const meridianMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uSweepActive: uConstSweepActive,
        uFade: uConstFade,
        uColor,
        uAccentColor,
        uLightFactor,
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
        uniform float uSweepActive;
        uniform float uFade;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying vec2 vUv;

        void main() {
          float eff = uSweepActive * uFade;
          if (eff <= 0.004) discard;
          // Leading razor-sharp meridian filament near u=0.88, soft aurora tail fading back to u=0
          float lead = exp(-pow((vUv.x - 0.88) * 16.0, 2.0));
          float veil = smoothstep(0.0, 0.88, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x)) * 0.42;
          float poleFade = sin(vUv.y * 3.14159265);
          float shimmer = 0.75 + 0.25 * sin(vUv.y * 24.0 - uTime * 11.0);
          float energy = (lead * 1.35 + veil * shimmer) * poleFade * eff;
          if (energy <= 0.005) discard;
          vec3 darkCol = min(mix(uColor, uAccentColor, lead * 0.75) * 3.4, vec3(5.6));
          vec3 lightCol = mix(vec3(0.03, 0.10, 0.088), vec3(0.64, 0.44, 0.14), lead * 0.8);
          gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), clamp(energy * mix(0.82, 0.56, uLightFactor), 0.0, 0.88));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  )
  const meridianMesh = new THREE.Mesh(meridianGeo, meridianMat)
  meridianMesh.frustumCulled = false
  constellationGroup.add(meridianMesh)

  // 6D. 260 Lattice Dissolve Stardust Particles
  const LATTICE_DUST_COUNT = 260
  const ldPos = new Float32Array(LATTICE_DUST_COUNT * 3)
  const ldMeta = new Float32Array(LATTICE_DUST_COUNT * 4) // [driftSpeed, size, delay, phase]
  for (let i = 0; i < LATTICE_DUST_COUNT; i++) {
    const [ai, bi] = edgePairs[i % edgePairs.length]
    const frac = seededRand(i, 141)
    const na = latticeNodes[ai].pos
    const nb = latticeNodes[bi].pos
    ldPos[i * 3] = THREE.MathUtils.lerp(na.x, nb.x, frac)
    ldPos[i * 3 + 1] = THREE.MathUtils.lerp(na.y, nb.y, frac)
    ldPos[i * 3 + 2] = THREE.MathUtils.lerp(na.z, nb.z, frac)
    ldMeta[i * 4] = 0.4 + seededRand(i, 142) * 0.9
    ldMeta[i * 4 + 1] = 0.65 + seededRand(i, 143) * 1.15
    ldMeta[i * 4 + 2] = seededRand(i, 144) * 0.25
    ldMeta[i * 4 + 3] = seededRand(i, 145) * Math.PI * 2
  }
  const latticeDustGeo = trackGeo(new THREE.BufferGeometry())
  latticeDustGeo.setAttribute('position', new THREE.BufferAttribute(ldPos, 3))
  latticeDustGeo.setAttribute('aMeta', new THREE.BufferAttribute(ldMeta, 4))

  const latticeDustMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uDissolve: uConstDissolve,
        uFade: uConstFade,
        uColor,
        uAccentColor,
        uDpr,
        uLightFactor,
      },
      vertexShader: `
        attribute vec4 aMeta;
        uniform float uTime;
        uniform float uDissolve;
        uniform float uFade;
        uniform float uDpr;
        varying float vAlpha;
        varying float vTint;

        void main() {
          float age = clamp((uDissolve - aMeta.z) / max(0.2, 1.0 - aMeta.z), 0.0, 1.0);
          vec3 dir = normalize(position + vec3(0.0, 0.0, 1e-6));
          vec3 p = position + dir * (age * 0.72 * aMeta.x) + vec3(0.0, age * 0.35, 0.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float env = smoothstep(0.0, 0.14, age) * (1.0 - smoothstep(0.35, 1.0, age));
          vAlpha = env * uFade * step(0.005, uDissolve);
          vTint = fract(aMeta.w * 0.7);
          float px = (19.0 * aMeta.y * uDpr * (1.0 - age * 0.5)) / max(1.4, -mv.z);
          gl_PointSize = clamp(px, 1.3, 9.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying float vAlpha;
        varying float vTint;
        void main() {
          if (vAlpha <= 0.005) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float r = length(uv);
          if (r > 0.5) discard;
          float core = smoothstep(0.5, 0.06, r);
          vec3 darkCol = min(mix(uColor, uAccentColor, vTint) * 2.8, vec3(4.8));
          vec3 lightCol = mix(vec3(0.02, 0.08, 0.07), vec3(0.60, 0.42, 0.14), vTint);
          gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), core * vAlpha * mix(0.88, 0.64, uLightFactor));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  const latticeDust = new THREE.Points(latticeDustGeo, latticeDustMat)
  latticeDust.frustumCulled = false
  constellationGroup.add(latticeDust)

  // ===========================================================================
  // MODE 7: PETAL CASCADE (Rising Helical Volumetric Light Mist Column + Pool + 380 Two-Stage Particles)
  // ===========================================================================
  const cascadeGroup = new THREE.Group()
  cascadeGroup.position.set(0, -0.62, 0) // Local Y === exact World Y
  cascadeGroup.visible = false
  group.add(cascadeGroup)

  // 7A. Helical Rising Volumetric Light Mist Column
  const mistColGeo = trackGeo(new THREE.CylinderGeometry(1.45, 2.35, 5.2, 48, 20, true))
  const mistColMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uMist: uCascadeMist,
        uFade: uCascadeFade,
        uColor,
        uAccentColor,
        uLightFactor,
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNorm;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vNorm = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uMist;
        uniform float uFade;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying vec2 vUv;
        varying vec3 vNorm;
        varying vec3 vViewPos;

        void main() {
          float eff = uMist * uFade;
          if (eff <= 0.004) discard;
          vec3 n = normalize(vNorm + vec3(0.0, 0.0, 1e-6));
          vec3 v = normalize(vViewPos + vec3(0.0, 0.0, 1e-6));
          float softEdge = pow(max(abs(dot(n, v)), 0.0001), 0.75);
          float vFade = smoothstep(0.0, 0.24, vUv.y) * (1.0 - smoothstep(0.56, 1.0, vUv.y));
          float helixA = sin(vUv.x * 18.8495 - vUv.y * 10.0 + uTime * 5.2) * 0.5 + 0.5;
          float helixB = cos(vUv.x * 31.4159 - vUv.y * 16.0 + uTime * 7.0) * 0.5 + 0.5;
          float streams = pow(max(helixA * 0.65 + helixB * 0.35, 0.0001), 1.55);
          float energy = softEdge * vFade * (0.22 + streams * 0.88) * eff;
          if (energy <= 0.004) discard;

          vec3 darkCol = min(mix(uColor, uAccentColor, streams * 0.65) * 2.25, vec3(4.2));
          vec3 lightCol = mix(vec3(0.03, 0.10, 0.085), vec3(0.58, 0.42, 0.16), streams * 0.7);
          gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), clamp(energy * mix(0.56, 0.34, uLightFactor), 0.0, 0.62));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  )
  const mistColumnMesh = new THREE.Mesh(mistColGeo, mistColMat)
  mistColumnMesh.position.y = -0.2
  mistColumnMesh.frustumCulled = false
  cascadeGroup.add(mistColumnMesh)

  // 7B. Lower Soft Mist Pool where falling petals transform & rise
  const mistPoolGeo = trackGeo(new THREE.PlaneGeometry(7.2, 7.2, 1, 1))
  mistPoolGeo.rotateX(-Math.PI / 2)
  const mistPoolMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uMist: uCascadeMist,
        uFade: uCascadeFade,
        uColor,
        uAccentColor,
        uLightFactor,
      },
      vertexShader: `
        varying vec2 vLocal;
        void main() {
          vLocal = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uMist;
        uniform float uFade;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying vec2 vLocal;

        void main() {
          float eff = uMist * uFade;
          if (eff <= 0.004) discard;
          float r = length(vLocal) / 3.4;
          if (r > 1.0) discard;
          float ang = atan(vLocal.y, vLocal.x + 1e-6);
          float swirl = 0.65 + 0.35 * sin(ang * 3.0 + r * 9.0 - uTime * 3.8);
          float disc = smoothstep(1.0, 0.08, r) * swirl;
          float ring = exp(-pow((r - 0.58) * 11.0, 2.0)) * 0.55;
          float energy = (disc * 0.52 + ring) * eff;
          if (energy <= 0.004) discard;
          vec3 darkCol = min(mix(uColor, uAccentColor, 0.45) * 2.1, vec3(3.8));
          vec3 lightCol = mix(vec3(0.03, 0.10, 0.088), vec3(0.58, 0.42, 0.15), ring);
          gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), clamp(energy * mix(0.65, 0.38, uLightFactor), 0.0, 0.72));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  )
  const mistPoolMesh = new THREE.Mesh(mistPoolGeo, mistPoolMat)
  mistPoolMesh.position.y = -2.15
  mistPoolMesh.frustumCulled = false
  cascadeGroup.add(mistPoolMesh)

  // 7C. 380 Two-Stage Blossom-Rain & Reverse-Waterfall Updraft Particles
  const CASCADE_COUNT = 380
  const cpDummy = new Float32Array(CASCADE_COUNT * 3)
  const cpSeed = new Float32Array(CASCADE_COUNT * 4) // [angle, radius, driftOffset, phase]
  const cpMeta = new Float32Array(CASCADE_COUNT * 3) // [size, speed, role]
  for (let i = 0; i < CASCADE_COUNT; i++) {
    cpSeed[i * 4] = seededRand(i, 171) * Math.PI * 2
    cpSeed[i * 4 + 1] = 0.35 + Math.pow(seededRand(i, 172), 0.75) * 2.25
    cpSeed[i * 4 + 2] = (seededRand(i, 173) - 0.3) * 2.2
    cpSeed[i * 4 + 3] = seededRand(i, 174)
    cpMeta[i * 3] = 0.65 + Math.pow(seededRand(i, 175), 1.4) * 1.3
    cpMeta[i * 3 + 1] = 0.75 + seededRand(i, 176) * 0.7
    cpMeta[i * 3 + 2] = i % 2 === 0 ? 0.0 : 1.0 // 0 = falling blossom motes, 1 = reverse updraft stream
  }
  const cascadeGeo = trackGeo(new THREE.BufferGeometry())
  cascadeGeo.setAttribute('position', new THREE.BufferAttribute(cpDummy, 3))
  cascadeGeo.setAttribute('aSeed', new THREE.BufferAttribute(cpSeed, 4))
  cascadeGeo.setAttribute('aMeta', new THREE.BufferAttribute(cpMeta, 3))

  const cascadePointsMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uProgress: uCascadeProgress,
        uRise: uCascadeRise,
        uFade: uCascadeFade,
        uColor,
        uAccentColor,
        uDpr,
        uLightFactor,
      },
      vertexShader: `
        attribute vec4 aSeed;
        attribute vec3 aMeta;
        uniform float uTime;
        uniform float uProgress;
        uniform float uRise;
        uniform float uFade;
        uniform float uDpr;
        varying float vAlpha;
        varying float vTint;

        void main() {
          vec3 p;
          float env = 0.0;
          if (aMeta.z < 0.5) {
            // Stage 1: Diagonal crosswind falling blossom motes (0.00 -> 0.52)
            float fU = clamp((uProgress - aSeed.w * 0.14) / 0.44, 0.0, 1.0);
            float flutter = sin(fU * 9.0 + aSeed.x * 3.0) * 0.38;
            float baseX = sin(aSeed.x) * aSeed.y;
            float baseZ = cos(aSeed.x) * aSeed.y;
            p = vec3(
              baseX + fU * (0.95 + aSeed.z * 0.45) + flutter,
              mix(1.15, -2.55, fU * fU * 0.65 + fU * 0.35),
              baseZ + fU * (-0.35 + aSeed.z * 0.35) + cos(fU * 7.5 + aSeed.x * 2.0) * 0.25
            );
            env = smoothstep(0.0, 0.14, fU) * (1.0 - smoothstep(0.62, 1.0, fU));
            vTint = 0.25;
          } else {
            // Stage 2: Helical reverse-waterfall luminous updraft (0.38 -> 1.00)
            float rU = clamp((uRise - aSeed.w * 0.2) / max(0.25, 1.0 - aSeed.w * 0.2), 0.0, 1.0);
            float eR = rU * rU * (3.0 - 2.0 * rU);
            float ang = aSeed.x + eR * 5.6 * aMeta.y;
            float rad = mix(aSeed.y * 1.15, 0.35 + aSeed.y * 0.55, eR) + sin(eR * 3.14159265) * 0.55;
            p = vec3(
              sin(ang) * rad,
              mix(-2.55, 2.25, eR),
              cos(ang) * rad
            );
            env = smoothstep(0.0, 0.12, rU) * (1.0 - smoothstep(0.68, 1.0, rU));
            vTint = 0.85;
          }

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float twinkle = 0.72 + 0.28 * sin(uTime * 10.0 + aSeed.x * 5.0);
          vAlpha = env * twinkle * uFade;
          float px = (21.0 * aMeta.x * uDpr) / max(1.5, -mv.z);
          gl_PointSize = clamp(px, 1.4, 10.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying float vAlpha;
        varying float vTint;
        void main() {
          if (vAlpha <= 0.005) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float r = length(uv);
          if (r > 0.5) discard;
          float core = smoothstep(0.5, 0.06, r);
          vec3 darkCol = min(mix(uColor, uAccentColor, vTint) * 2.65, vec3(4.8));
          vec3 lightCol = mix(vec3(0.025, 0.082, 0.070), vec3(0.60, 0.42, 0.14), vTint);
          gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), core * vAlpha * mix(0.88, 0.68, uLightFactor));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  const cascadePoints = new THREE.Points(cascadeGeo, cascadePointsMat)
  cascadePoints.frustumCulled = false
  cascadeGroup.add(cascadePoints)

  // ===========================================================================
  // MODE 8: DIMENSIONAL RIFT FOLD (Vertical Portal Slit + YZ Threshold + L1 Diamond Rings + 240 Sparks)
  // ===========================================================================
  const riftGroup = new THREE.Group()
  riftGroup.position.set(0, -0.07, 0) // World heart (0, 0.55, 0)
  riftGroup.visible = false
  group.add(riftGroup)

  // 8A. Front-Visible Vertical Dimensional Tear Portal (height ~5.2)
  const riftFrontGeo = trackGeo(new THREE.PlaneGeometry(2.2, 5.4, 1, 1))
  const riftFrontMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uOpen: uRiftOpen,
        uClimax: uRiftClimax,
        uFade: uRiftFade,
        uColor,
        uAccentColor,
        uLightFactor,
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
        uniform float uOpen;
        uniform float uClimax;
        uniform float uFade;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying vec2 vUv;

        void main() {
          float eff = uOpen * uFade;
          if (eff <= 0.004) discard;
          vec2 p = (vUv - vec2(0.5)) * 2.0; // x in [-1,1], y in [-1,1]
          float yExtent = max(0.06, uOpen);
          float ay = abs(p.y) / yExtent;
          if (ay > 1.0) discard;

          // Vesica-piscis tear profile widest at center, razor-sharp tapered tips top & bottom
          float vTaper = pow(max(1.0 - ay * ay, 0.0001), 0.72);
          float slitW = (0.14 + uOpen * 0.24 + uClimax * 0.22) * vTaper;
          float ax = abs(p.x);

          float coreSlit = exp(-pow(ax / max(0.015, slitW * 0.24), 2.0)) * (1.25 + uClimax * 1.4);
          float edgeFil = exp(-pow((ax - slitW * 0.85) / max(0.02, slitW * 0.22), 2.0));
          float flow = 0.62 + 0.38 * sin(p.y * 18.0 - uTime * 11.5);
          float aura = exp(-pow(ax / max(0.06, slitW * 1.85), 2.0)) * 0.38;

          float energy = (coreSlit + edgeFil * flow * 1.15 + aura) * vTaper * eff;
          if (energy <= 0.005) discard;

          vec3 darkCol = min(mix(uColor, uAccentColor, clamp(coreSlit * 0.65 + uClimax * 0.35, 0.0, 1.0)) * (2.8 + uClimax * 1.6), vec3(6.2));
          // Celadon light mode: xuan-paper scroll vertical ink seam + twin kintsugi gold edge threads
          vec3 celadonInk = vec3(0.016, 0.052, 0.044);
          vec3 kintsugiGold = vec3(0.68, 0.48, 0.14);
          vec3 lightCol = mix(celadonInk, kintsugiGold, clamp(edgeFil * 0.85 + uClimax * 0.3, 0.0, 1.0));

          gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), clamp(energy * mix(0.92, 0.72, uLightFactor), 0.0, mix(0.96, 0.78, uLightFactor)));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  )
  const riftFrontMesh = new THREE.Mesh(riftFrontGeo, riftFrontMat)
  riftFrontMesh.frustumCulled = false
  riftGroup.add(riftFrontMesh)

  // 8B. True 3D YZ Threshold Curtain on x = 0 plane (visible from oblique angles as wings slice through)
  const riftDepthGeo = trackGeo(new THREE.PlaneGeometry(2.8, 5.4, 1, 1))
  riftDepthGeo.rotateY(Math.PI / 2)
  const riftDepthMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uOpen: uRiftOpen,
        uClimax: uRiftClimax,
        uFade: uRiftFade,
        uColor,
        uAccentColor,
        uLightFactor,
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
        uniform float uOpen;
        uniform float uClimax;
        uniform float uFade;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying vec2 vUv;

        void main() {
          float eff = uOpen * uFade;
          if (eff <= 0.004) discard;
          vec2 p = (vUv - vec2(0.5)) * 2.0;
          float r = length(vec2(p.x * 1.15, p.y / max(0.08, uOpen)));
          if (r > 1.0) discard;
          float rim = exp(-pow((r - 0.88) * 14.0, 2.0));
          float rib = 0.55 + 0.45 * sin(p.y * 24.0 + abs(p.x) * 10.0 - uTime * 9.0);
          float fill = smoothstep(1.0, 0.15, r) * (0.22 + uClimax * 0.48) * rib;
          float energy = (fill + rim * 1.1) * eff;
          if (energy <= 0.005) discard;
          vec3 darkCol = min(mix(uColor, uAccentColor, rim * 0.6 + uClimax * 0.4) * 2.6, vec3(5.2));
          vec3 lightCol = mix(vec3(0.025, 0.085, 0.074), vec3(0.64, 0.45, 0.14), rim * 0.75);
          gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), clamp(energy * mix(0.65, 0.42, uLightFactor), 0.0, 0.75));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  )
  const riftDepthMesh = new THREE.Mesh(riftDepthGeo, riftDepthMat)
  riftDepthMesh.frustumCulled = false
  riftGroup.add(riftDepthMesh)

  // 8C. Expanding L1 Diamond Light-Crystal Rings (XY vertical + XZ horizontal echo)
  const riftDiamondVertGeo = trackGeo(new THREE.PlaneGeometry(7.8, 7.8, 1, 1))
  const riftDiamondHorizGeo = trackGeo(new THREE.PlaneGeometry(7.8, 7.8, 1, 1))
  riftDiamondHorizGeo.rotateX(-Math.PI / 2)

  const riftDiamondMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uClimax: uRiftClimax,
        uClose: uRiftClose,
        uFade: uRiftFade,
        uColor,
        uAccentColor,
        uLightFactor,
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uClimax;
        uniform float uClose;
        uniform float uFade;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying vec2 vUv;

        void main() {
          if (uFade <= 0.004) discard;
          vec2 p = (vUv - vec2(0.5)) * 2.0;
          // L1 Manhattan diamond crystal contour
          float d = abs(p.x) + abs(p.y);
          if (d > 1.05) discard;

          float r1 = 0.08 + uClimax * 0.62;
          float waveA = exp(-pow((d - r1) * 24.0, 2.0)) * uClimax * 0.9;

          float eClose = 1.0 - pow(max(1.0 - uClose, 0.0001), 2.6);
          float r2 = 0.06 + eClose * 0.94;
          float bandB = exp(-pow((d - r2) * 26.0, 2.0));
          float echoB = exp(-pow((d - (r2 - 0.11)) * 20.0, 2.0)) * 0.45;
          float envB = smoothstep(0.0, 0.08, uClose) * (1.0 - smoothstep(0.45, 1.0, uClose));
          float waveB = (bandB + echoB) * envB * 1.25;

          float energy = (waveA + waveB) * uFade;
          if (energy <= 0.005) discard;
          vec3 darkCol = min(mix(uColor, uAccentColor, 0.55) * 3.4, vec3(5.8));
          vec3 lightCol = mix(vec3(0.03, 0.10, 0.088), vec3(0.66, 0.46, 0.14), 0.65);
          gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), clamp(energy * mix(0.88, 0.56, uLightFactor), 0.0, 0.92));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  )
  const riftDiamondVertMesh = new THREE.Mesh(riftDiamondVertGeo, riftDiamondMat)
  riftDiamondVertMesh.frustumCulled = false
  riftGroup.add(riftDiamondVertMesh)

  const riftDiamondHorizMesh = new THREE.Mesh(riftDiamondHorizGeo, riftDiamondMat)
  riftDiamondHorizMesh.position.y = -0.35
  riftDiamondHorizMesh.frustumCulled = false
  riftGroup.add(riftDiamondHorizMesh)

  // 8D. 240 Rift Seam & Diamond Burst Sparks
  const RIFT_SPARK_COUNT = 240
  const rsDummy = new Float32Array(RIFT_SPARK_COUNT * 3)
  const rsSeed = new Float32Array(RIFT_SPARK_COUNT * 4) // [yPos, sideSign, speed, phase]
  for (let i = 0; i < RIFT_SPARK_COUNT; i++) {
    rsSeed[i * 4] = (seededRand(i, 201) * 2 - 1) * 2.45
    rsSeed[i * 4 + 1] = i % 2 === 0 ? 1.0 : -1.0
    rsSeed[i * 4 + 2] = 0.65 + seededRand(i, 202) * 1.2
    rsSeed[i * 4 + 3] = seededRand(i, 203)
  }
  const riftSparksGeo = trackGeo(new THREE.BufferGeometry())
  riftSparksGeo.setAttribute('position', new THREE.BufferAttribute(rsDummy, 3))
  riftSparksGeo.setAttribute('aSeed', new THREE.BufferAttribute(rsSeed, 4))

  const riftSparksMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime,
        uOpen: uRiftOpen,
        uClimax: uRiftClimax,
        uClose: uRiftClose,
        uFade: uRiftFade,
        uColor,
        uAccentColor,
        uDpr,
        uLightFactor,
      },
      vertexShader: `
        attribute vec4 aSeed;
        uniform float uTime;
        uniform float uOpen;
        uniform float uClimax;
        uniform float uClose;
        uniform float uFade;
        uniform float uDpr;
        varying float vAlpha;
        varying float vTint;

        void main() {
          float y = aSeed.x * max(0.2, uOpen);
          float drift = fract(aSeed.w + uTime * aSeed.z * 0.7);
          float xOut = aSeed.y * (0.06 + drift * 0.65 * uOpen + uClose * 2.4 * aSeed.z);
          float zOff = sin(aSeed.w * 6.2831 + uTime * 3.0) * (0.28 + uClimax * 0.45);
          vec3 p = vec3(xOut, y + (drift - 0.5) * 0.5, zOff);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float env = max(uOpen, smoothstep(0.0, 0.15, uClose) * (1.0 - smoothstep(0.45, 1.0, uClose)));
          float life = smoothstep(0.0, 0.15, drift) * (1.0 - smoothstep(0.55, 1.0, drift));
          vAlpha = env * max(life, uClose * 0.85) * uFade;
          vTint = aSeed.w;
          float px = (20.0 * uDpr * (0.65 + uClimax * 0.45)) / max(1.5, -mv.z);
          gl_PointSize = clamp(px, 1.3, 9.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uLightFactor;
        varying float vAlpha;
        varying float vTint;
        void main() {
          if (vAlpha <= 0.005) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float r = length(uv);
          if (r > 0.5) discard;
          float core = smoothstep(0.5, 0.05, r);
          vec3 darkCol = min(mix(uColor, uAccentColor, vTint) * 3.0, vec3(5.2));
          vec3 lightCol = mix(vec3(0.02, 0.08, 0.07), vec3(0.64, 0.44, 0.14), vTint);
          gl_FragColor = vec4(mix(darkCol, lightCol, uLightFactor), core * vAlpha * mix(0.9, 0.66, uLightFactor));
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  const riftSparks = new THREE.Points(riftSparksGeo, riftSparksMat)
  riftSparks.frustumCulled = false
  riftGroup.add(riftSparks)

  // ===========================================================================
  // State & Cross-Mode Smooth Lifecycle Controller (8 Independent Fade Channels)
  // ===========================================================================
  let activeMode: TransitionMode | null = null
  let modeElapsed = 0
  let modeDuration = 1.65
  let nextEchoSlot = 0

  const syncBlending = (isLightMode: boolean): void => {
    const targetBlend = isLightMode ? THREE.NormalBlending : THREE.AdditiveBlending
    for (const mat of blendManagedMats) {
      if (mat.blending !== targetBlend) {
        mat.blending = targetBlend
      }
    }
  }

  const trigger = (
    mode: TransitionMode,
    primaryHex: string,
    secondaryHex: string,
    isLightMode: boolean,
    durationSec = 1.65,
    radiusScale = 1.0,
  ): void => {
    uColor.value.set(primaryHex)
    uAccentColor.value.set(secondaryHex)
    uLightFactor.value = isLightMode ? 1.0 : 0.0
    uRadiusScale.value = radiusScale
    syncBlending(isLightMode)

    activeMode = mode
    modeElapsed = 0
    modeDuration = Math.max(0.5, durationSec)

    if (mode === 'orbital') {
      ribbonGroup.scale.setScalar(radiusScale)
      orbitalRingBase.scale.setScalar(radiusScale)
      uOrbitalProgress.value = 0.002
      uOrbitalFade.value = 1.0
      orbitalGroup.visible = true
    } else if (mode === 'phase_burn') {
      uPhaseActive.value = 0.01
      uPhaseRadius.value = 0.02
      uPhaseFade.value = 1.0
      phaseShellMesh.scale.setScalar(0.02)
      phaseGroup.visible = true
    } else if (mode === 'laser_print') {
      uLaserActive.value = 1.0
      uLaserScanY.value = -1.6
      uLaserApexFlash.value = 0.0
      uLaserRainActive.value = 0.0
      uLaserFade.value = 1.0
      scanHeadGroup.position.y = -1.6
      laserGroup.visible = true
    } else if (mode === 'counter_vortex') {
      uArmillaryProgress.value = 0.002
      uArmillaryFade.value = 1.0
      armillaryGroup.visible = true
      for (const r of echoRipples) {
        r.active = false
        r.mesh.visible = false
        r.uP.value = 1.0
      }
    } else if (mode === 'singularity') {
      uSingProgress.value = 0.002
      uSingCharge.value = 0.0
      uSingBurst.value = 0.0
      uSingFade.value = 1.0
      eventHorizonMesh.scale.setScalar(0.08)
      supernovaShellMesh.scale.setScalar(0.05)
      singularityGroup.visible = true
    } else if (mode === 'constellation') {
      constellationGroup.scale.setScalar(radiusScale)
      uConstGrow.value = 0.02
      uConstSweepLon.value = 0.0
      uConstSweepActive.value = 0.0
      uConstDissolve.value = 0.0
      uConstFade.value = 1.0
      constellationGroup.visible = true
    } else if (mode === 'cascade') {
      uCascadeProgress.value = 0.002
      uCascadeMist.value = 0.0
      uCascadeRise.value = 0.0
      uCascadeFade.value = 1.0
      cascadeGroup.visible = true
    } else if (mode === 'rift_fold') {
      uRiftOpen.value = 0.02
      uRiftClimax.value = 0.0
      uRiftClose.value = 0.0
      uRiftFade.value = 1.0
      riftGroup.visible = true
    }

    group.visible = true
  }

  const setPhaseState = (active: number, radius: number): void => {
    uPhaseActive.value = active
    uPhaseRadius.value = radius
    phaseShellMesh.scale.setScalar(Math.max(0.02, radius))
  }

  const setLaserState = (
    active: number,
    scanY: number,
    apexFlash: number,
    printRainActive: number,
  ): void => {
    uLaserActive.value = active
    uLaserScanY.value = scanY
    uLaserApexFlash.value = apexFlash
    uLaserRainActive.value = printRainActive
    scanHeadGroup.position.y = scanY
  }

  const triggerArmillaryEcho = (localY: number): void => {
    const slot = echoRipples[nextEchoSlot % echoRipples.length]
    nextEchoSlot++
    slot.active = true
    slot.elapsed = 0
    slot.uP.value = 0.002
    slot.mesh.position.y = localY
    slot.mesh.visible = true
  }

  const setSingularityState = (progress: number, charge: number, burstProgress: number): void => {
    uSingProgress.value = progress
    uSingCharge.value = charge
    uSingBurst.value = burstProgress

    // Event horizon swells during swallow, compresses fiercely during charge, vanishes on supernova
    let coreScale = 0.06
    if (progress < 0.365) {
      const k = THREE.MathUtils.clamp(progress / 0.365, 0, 1)
      coreScale = THREE.MathUtils.lerp(0.06, 0.56, 1 - Math.pow(1 - k, 2.2))
    } else if (progress < 0.459) {
      const k = THREE.MathUtils.clamp((progress - 0.365) / 0.094, 0, 1)
      coreScale = THREE.MathUtils.lerp(0.56, 0.24, k * k)
    } else {
      const k = THREE.MathUtils.clamp((progress - 0.459) / 0.08, 0, 1)
      coreScale = THREE.MathUtils.lerp(0.24, 0.01, k)
    }
    eventHorizonMesh.scale.setScalar(coreScale)

    const diskScale =
      progress < 0.459
        ? THREE.MathUtils.lerp(0.45, 1.08, Math.sin(Math.min(1, progress / 0.459) * Math.PI * 0.72)) *
          (1 - charge * 0.32)
        : THREE.MathUtils.lerp(0.75, 1.35, Math.min(1, burstProgress * 2.5))
    singTiltGroup.scale.setScalar(Math.max(0.05, diskScale))

    const shellR = burstProgress > 0.001 ? 0.14 + (1 - Math.pow(1 - burstProgress, 2.8)) * 4.5 : 0.02
    supernovaShellMesh.scale.setScalar(shellR)
  }

  const setConstellationState = (
    yaw: number,
    grow: number,
    sweepLon: number,
    sweepActive: number,
    dissolve: number,
  ): void => {
    constellationGroup.rotation.y = yaw
    uConstGrow.value = grow
    uConstSweepLon.value = sweepLon
    uConstSweepActive.value = sweepActive
    uConstDissolve.value = dissolve
    meridianMesh.rotation.y = sweepLon
  }

  const setCascadeState = (progress: number, mistSurge: number, risePhase: number): void => {
    uCascadeProgress.value = progress
    uCascadeMist.value = mistSurge
    uCascadeRise.value = risePhase
  }

  const setRiftState = (
    yaw: number,
    openAmount: number,
    climaxFlash: number,
    closePulse: number,
  ): void => {
    riftGroup.rotation.y = yaw
    uRiftOpen.value = openAmount
    uRiftClimax.value = climaxFlash
    uRiftClose.value = closePulse
  }

  const setWarmUpVisible = (visible: boolean): void => {
    group.visible = visible
    orbitalGroup.visible = visible
    phaseGroup.visible = visible
    laserGroup.visible = visible
    armillaryGroup.visible = visible
    singularityGroup.visible = visible
    constellationGroup.visible = visible
    cascadeGroup.visible = visible
    riftGroup.visible = visible
    for (const r of echoRipples) {
      r.mesh.visible = visible
    }
  }

  const update = (dt: number): void => {
    uTime.value += dt
    const fadeOutStep = dt / 0.18 // Guaranteed <=0.18s smooth fade-out on cross-mode interruption

    if (activeMode !== null) {
      modeElapsed += dt
      const p = Math.min(1.0, modeElapsed / modeDuration)

      if (activeMode === 'orbital') {
        uOrbitalProgress.value = p
        const slowFactor = 0.35 + 0.65 * Math.abs(Math.cos(p * Math.PI))
        for (let i = 0; i < ribbonMeshes.length; i++) {
          const dir = i % 2 === 0 ? 1 : -1
          ribbonMeshes[i].rotation.y += dt * (1.28 + i * 0.22) * slowFactor * dir
        }
        orbitalRingBase.rotation.y += dt * 0.85
      } else if (activeMode === 'laser_print') {
        laserDiskMesh.rotation.y += dt * 1.4
        curtainMesh.rotation.y -= dt * 0.65
      } else if (activeMode === 'counter_vortex') {
        uArmillaryProgress.value = p
        const expandEnv = Math.sin(Math.min(1, p) * Math.PI)
        const spinBoost = 0.4 + 1.15 * Math.sin(Math.min(1, p) * Math.PI)
        for (let i = 0; i < armillaryRingMeshes.length; i++) {
          const cfg = armillaryConfigs[i]
          const m = armillaryRingMeshes[i]
          m.rotation.y += dt * cfg.speed * spinBoost * cfg.dir
          m.scale.setScalar(0.75 + 0.35 * expandEnv)
        }
        beamMesh.rotation.y += dt * 2.2
      } else if (activeMode === 'singularity') {
        accretionDiskMesh.rotation.y += dt * (4.5 + uSingCharge.value * 7.5)
        accretionLensMesh.rotation.z -= dt * (3.2 + uSingCharge.value * 5.0)
        polarJetMesh.rotation.y += dt * 6.0
      } else if (activeMode === 'cascade') {
        mistColumnMesh.rotation.y += dt * 1.15
        mistPoolMesh.rotation.y -= dt * 0.6
      }

      if (p >= 1.0) {
        activeMode = null
      }
    }

    // Update active armillary tier lock-in ripples
    let anyRippleActive = false
    for (const r of echoRipples) {
      if (r.active) {
        r.elapsed += dt
        const rp = Math.min(1.0, r.elapsed / 0.46)
        r.uP.value = rp
        if (rp >= 1.0) {
          r.active = false
          r.mesh.visible = false
        } else {
          anyRippleActive = true
        }
      }
    }

    // Smoothly fade out any non-active mode channels within 0.18s (zero lingering effects!)
    if (activeMode !== 'orbital' && uOrbitalFade.value > 0) {
      uOrbitalFade.value = Math.max(0, uOrbitalFade.value - fadeOutStep)
    }
    if (activeMode !== 'phase_burn' && uPhaseFade.value > 0) {
      uPhaseFade.value = Math.max(0, uPhaseFade.value - fadeOutStep)
    }
    if (activeMode !== 'laser_print' && uLaserFade.value > 0) {
      uLaserFade.value = Math.max(0, uLaserFade.value - fadeOutStep)
    }
    if (activeMode !== 'counter_vortex' && !anyRippleActive && uArmillaryFade.value > 0) {
      uArmillaryFade.value = Math.max(0, uArmillaryFade.value - fadeOutStep)
    }
    if (activeMode !== 'singularity' && uSingFade.value > 0) {
      uSingFade.value = Math.max(0, uSingFade.value - fadeOutStep)
    }
    if (activeMode !== 'constellation' && uConstFade.value > 0) {
      uConstFade.value = Math.max(0, uConstFade.value - fadeOutStep)
    }
    if (activeMode !== 'cascade' && uCascadeFade.value > 0) {
      uCascadeFade.value = Math.max(0, uCascadeFade.value - fadeOutStep)
    }
    if (activeMode !== 'rift_fold' && uRiftFade.value > 0) {
      uRiftFade.value = Math.max(0, uRiftFade.value - fadeOutStep)
    }

    orbitalGroup.visible = uOrbitalFade.value > 0.004
    phaseGroup.visible = uPhaseFade.value > 0.004 && uPhaseActive.value > 0.004
    laserGroup.visible = uLaserFade.value > 0.004 && uLaserActive.value > 0.004
    armillaryGroup.visible = uArmillaryFade.value > 0.004
    singularityGroup.visible = uSingFade.value > 0.004
    constellationGroup.visible = uConstFade.value > 0.004
    cascadeGroup.visible = uCascadeFade.value > 0.004
    riftGroup.visible = uRiftFade.value > 0.004

    group.visible =
      orbitalGroup.visible ||
      phaseGroup.visible ||
      laserGroup.visible ||
      armillaryGroup.visible ||
      singularityGroup.visible ||
      constellationGroup.visible ||
      cascadeGroup.visible ||
      riftGroup.visible
  }

  const setPixelRatio = (dpr: number): void => {
    uDpr.value = dpr
  }

  const dispose = (): void => {
    for (const geo of disposableGeos) geo.dispose()
    for (const mat of disposableMats) mat.dispose()
  }

  return {
    group,
    trigger,
    setPhaseState,
    setLaserState,
    triggerArmillaryEcho,
    setSingularityState,
    setConstellationState,
    setCascadeState,
    setRiftState,
    setWarmUpVisible,
    update,
    setPixelRatio,
    dispose,
  }
}

