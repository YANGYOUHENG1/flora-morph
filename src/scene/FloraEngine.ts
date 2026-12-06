import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import type {
  CameraPreset,
  FloraStats,
  MaterialArchetype,
  StyleId,
  TransitionMode,
} from '../types/flora'
import { ARCHETYPE_LABELS, STYLES } from './config/styles'
import {
  buildFibonacciLatticeNodes,
  createShockwaveEffect,
  FIBONACCI_LATTICE_RADIUS,
  type FibonacciLatticeNode,
  type ShockwaveEffect,
} from './effects/shockwaveEffect'
import {
  BACKDROP_CONFIGS,
  createCosmicBackdrop,
  type CosmicBackdrop,
} from './environment/cosmicBackdrop'
import { createStudioEnvironments, type StudioEnvironments } from './environment/studioEnvs'
import {
  buildPhyllotaxisSpecs,
  buildStamensData,
  createAntherGeometry,
  createCalyxSepalGeometry,
  createPetalGeometry,
  createPetalPointCloudGeometry,
  createPistilGeometry,
  createPolarRingGeometry,
  createReceptacleGeometry,
  createStemGeometry,
  mergeIndexedGeometries,
  type PetalSpec,
} from './geometry/flowerGeometry'
import { createFloraMaterials, type FloraMaterialLibrary } from './materials/floraMaterials'
import { createParticleSystems, type FloraParticleSystems } from './particles/particleSystems'
import { createProceduralTexturePack, type ProceduralTexturePack } from './textures/proceduralTextures'

interface PetalNode {
  spec: PetalSpec
  pivot: THREE.Group
  tiltGroup: THREE.Group
  mesh: THREE.Mesh
  wireMesh: THREE.Mesh
  points: THREE.Points
  currentArchetype: MaterialArchetype
  pendingArchetype: MaterialArchetype | null
  // Live 3D spatial state (preserved seamlessly on cross-mode rapid clicks)
  scatterR: number
  scatterY: number
  scatterX: number
  scatterZ: number
  orbitAngle: number
  yawOffset: number
  flipAngle: number
  scatterPitch: number
  scatterRoll: number
  petalScale: number
  // Snapshot taken at the start of each morph for zero-jump interruption continuity
  startR: number
  startY: number
  startX: number
  startZ: number
  startOrbit: number
  endOrbit: number
  startYaw: number
  startFlip: number
  startPitch: number
  startRoll: number
  startScale: number
  // Per-petal target spatial coordinates (cylindrical or Cartesian depending on mode)
  targetR: number
  targetY: number
  targetX: number
  targetZ: number
  targetPitch: number
  targetRoll: number
  // Mode-specific trigger coordinates & static geometry metadata
  petalDist: number
  petalPrintY: number
  laserTierLiftY: number
  armillaryTier: 0 | 1 | 2
  wingSign: 1 | -1
  latticeNode: FibonacciLatticeNode
  cascadeDropY: number
  scanLifted: boolean
  burstFlashed: boolean
  // Per-petal staggered schedule (seconds from morph start)
  detachStart: number
  detachEnd: number
  flipStart: number
  flipEnd: number
  returnStart: number
  returnEnd: number
  /** 0..1 wave lift & scale pulse ignited on material swap */
  morphWave: number
  /** 0..1 emissive edge flash ignited on material swap */
  swapFlash: number
  /** 0..1 damped spring blossoming flare triggered on gravitational lock-in */
  landImpulse: number
  /** Multiplier for landFlare (1.0 normal, 1.45 in phase_burn) */
  landAmp: number
  landTriggered: boolean
}

interface CameraFlightState {
  elapsed: number
  duration: number
  startSpherical: THREE.Spherical
  endSpherical: THREE.Spherical
  deltaTheta: number
  startTarget: THREE.Vector3
  endTarget: THREE.Vector3
}

interface AnatomyTheme {
  stemColor: THREE.Color
  calyxColor: THREE.Color
  roughness: number
  metalness: number
  clearcoat: number
  envMapIntensity: number
  bumpScale: number
  stemEmissive: THREE.Color
  stemEmissiveIntensity: number
  calyxEmissive: THREE.Color
  calyxEmissiveIntensity: number
  anatomyWireOpacity: number
  pistilColor: THREE.Color
  pistilEmissive: THREE.Color
  pistilEmissiveIntensity: number
  filamentColor: THREE.Color
  antherColor: THREE.Color
  antherEmissive: THREE.Color
  antherEmissiveIntensity: number
}

const ANATOMY_THEMES: Record<StyleId, AnatomyTheme> = {
  celadon: {
    stemColor: new THREE.Color('#5B766B'),
    calyxColor: new THREE.Color('#648074'),
    roughness: 0.32,
    metalness: 0.05,
    clearcoat: 0.72,
    envMapIntensity: 0.85,
    bumpScale: 0.0,
    stemEmissive: new THREE.Color('#000000'),
    stemEmissiveIntensity: 0.0,
    calyxEmissive: new THREE.Color('#000000'),
    calyxEmissiveIntensity: 0.0,
    anatomyWireOpacity: 0.0,
    pistilColor: new THREE.Color('#D7C89C'),
    pistilEmissive: new THREE.Color('#8E7438'),
    pistilEmissiveIntensity: 0.2,
    filamentColor: new THREE.Color('#DFD4B8'),
    antherColor: new THREE.Color('#F2D590'),
    antherEmissive: new THREE.Color('#E0AC48'),
    antherEmissiveIntensity: 0.92,
  },
  mercury: {
    stemColor: new THREE.Color('#8E9CB2'),
    calyxColor: new THREE.Color('#98A6BC'),
    roughness: 0.11,
    metalness: 1.0,
    clearcoat: 0.0,
    envMapIntensity: 0.92,
    bumpScale: 0.0,
    stemEmissive: new THREE.Color('#000000'),
    stemEmissiveIntensity: 0.0,
    calyxEmissive: new THREE.Color('#000000'),
    calyxEmissiveIntensity: 0.0,
    anatomyWireOpacity: 0.0,
    pistilColor: new THREE.Color('#DCE6F6'),
    pistilEmissive: new THREE.Color('#6B82A6'),
    pistilEmissiveIntensity: 0.34,
    filamentColor: new THREE.Color('#DCE6F6'),
    antherColor: new THREE.Color('#EEF4FF'),
    antherEmissive: new THREE.Color('#B4D0FA'),
    antherEmissiveIntensity: 0.88,
  },
  telemetry: {
    stemColor: new THREE.Color('#04131B'),
    calyxColor: new THREE.Color('#04131B'),
    roughness: 0.36,
    metalness: 0.45,
    clearcoat: 0.1,
    envMapIntensity: 0.3,
    bumpScale: 0.0,
    stemEmissive: new THREE.Color('#0B4B63'),
    stemEmissiveIntensity: 0.44,
    calyxEmissive: new THREE.Color('#0B4B63'),
    calyxEmissiveIntensity: 0.58,
    anatomyWireOpacity: 0.24,
    pistilColor: new THREE.Color('#104B64'),
    pistilEmissive: new THREE.Color('#28DEFF'),
    pistilEmissiveIntensity: 0.72,
    filamentColor: new THREE.Color('#349AB8'),
    antherColor: new THREE.Color('#B8F8FF'),
    antherEmissive: new THREE.Color('#32E4FF'),
    antherEmissiveIntensity: 1.66,
  },
  prism: {
    stemColor: new THREE.Color('#172544'),
    calyxColor: new THREE.Color('#1B2C52'),
    roughness: 0.14,
    metalness: 0.25,
    clearcoat: 0.85,
    envMapIntensity: 0.92,
    bumpScale: 0.0,
    stemEmissive: new THREE.Color('#0A1836'),
    stemEmissiveIntensity: 0.18,
    calyxEmissive: new THREE.Color('#102248'),
    calyxEmissiveIntensity: 0.26,
    anatomyWireOpacity: 0.0,
    pistilColor: new THREE.Color('#E8BC6E'),
    pistilEmissive: new THREE.Color('#F29E34'),
    pistilEmissiveIntensity: 0.85,
    filamentColor: new THREE.Color('#F2D294'),
    antherColor: new THREE.Color('#FFE0A0'),
    antherEmissive: new THREE.Color('#FFB03E'),
    antherEmissiveIntensity: 1.72,
  },
  magma: {
    stemColor: new THREE.Color('#14100F'),
    calyxColor: new THREE.Color('#151110'),
    roughness: 0.95,
    metalness: 0.08,
    clearcoat: 0.0,
    envMapIntensity: 0.14,
    bumpScale: 0.055,
    stemEmissive: new THREE.Color('#220902'),
    stemEmissiveIntensity: 0.14,
    calyxEmissive: new THREE.Color('#3A1004'),
    calyxEmissiveIntensity: 0.4,
    anatomyWireOpacity: 0.0,
    pistilColor: new THREE.Color('#5A1C0B'),
    pistilEmissive: new THREE.Color('#FF5A14'),
    pistilEmissiveIntensity: 1.42,
    filamentColor: new THREE.Color('#7A341C'),
    antherColor: new THREE.Color('#FFCA86'),
    antherEmissive: new THREE.Color('#FF6618'),
    antherEmissiveIntensity: 2.32,
  },
  chimera: {
    stemColor: new THREE.Color('#1C1F2B'),
    calyxColor: new THREE.Color('#202330'),
    roughness: 0.28,
    metalness: 0.75,
    clearcoat: 0.12,
    envMapIntensity: 0.65,
    bumpScale: 0.012,
    stemEmissive: new THREE.Color('#0C101A'),
    stemEmissiveIntensity: 0.14,
    calyxEmissive: new THREE.Color('#161824'),
    calyxEmissiveIntensity: 0.2,
    anatomyWireOpacity: 0.08,
    pistilColor: new THREE.Color('#E8C580'),
    pistilEmissive: new THREE.Color('#F59F40'),
    pistilEmissiveIntensity: 1.05,
    filamentColor: new THREE.Color('#E2D0B0'),
    antherColor: new THREE.Color('#FFE8BA'),
    antherEmissive: new THREE.Color('#FFBC5C'),
    antherEmissiveIntensity: 1.98,
  },
}

const ALL_ARCHETYPES: readonly MaterialArchetype[] = [
  'celadon',
  'mercury',
  'telemetry',
  'prism',
  'magma',
] as const

const TWO_PI = Math.PI * 2
const BASE_FOV = 38
const BASE_MODE_DURATIONS: Record<TransitionMode, number> = {
  orbital: 1.65,
  phase_burn: 1.5,
  laser_print: 1.6,
  counter_vortex: 1.55,
  singularity: 1.7,
  constellation: 1.75,
  cascade: 1.75,
  rift_fold: 1.65,
}
const SHUFFLE_MODE_DURATIONS: Record<TransitionMode, number> = {
  orbital: 1.15,
  phase_burn: 1.25,
  laser_print: 1.32,
  counter_vortex: 1.28,
  singularity: 1.35,
  constellation: 1.4,
  cascade: 1.4,
  rift_fold: 1.32,
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
}

function normalizeSignedAngle(a: number): number {
  let out = ((a % TWO_PI) + TWO_PI) % TWO_PI
  if (out > Math.PI) out -= TWO_PI
  return out
}

/**
 * Snappy gravitational pull into a crisp spring-damped BackOut lock-in (subtle ~2.5% magnetic overshoot).
 */
function easeGravitySnap(u: number): number {
  if (u <= 0) return 0
  if (u >= 1) return 1
  if (u < 0.5) {
    return 4 * u * u * u
  }
  const c1 = 1.18
  const c3 = c1 + 1
  const k = (u - 0.5) * 2
  const back = 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2)
  return 0.5 + 0.5 * back
}

/**
 * Mode-specific cinematic Dolly-Zoom FOV optical breathing curve for all 8 transitions.
 */
function evaluateModeFov(mode: TransitionMode, m: number, amp: number): number {
  if (m <= 0 || m >= 1) return BASE_FOV

  if (mode === 'orbital') {
    // 38 -> 37.2 -> 44.5 -> 43.2 -> 36.5 -> 38
    if (m < 0.14) return BASE_FOV - 0.8 * amp * easeInOutCubic(m / 0.14)
    if (m < 0.42) {
      const t = 1 - Math.pow(1 - (m - 0.14) / 0.28, 2.6)
      return THREE.MathUtils.lerp(BASE_FOV - 0.8 * amp, BASE_FOV + 6.5 * amp, t)
    }
    if (m < 0.62) {
      return THREE.MathUtils.lerp(
        BASE_FOV + 6.5 * amp,
        BASE_FOV + 5.2 * amp,
        easeInOutCubic((m - 0.42) / 0.2),
      )
    }
    if (m < 0.84) {
      return THREE.MathUtils.lerp(
        BASE_FOV + 5.2 * amp,
        BASE_FOV - 1.5 * amp,
        easeInOutCubic((m - 0.62) / 0.22),
      )
    }
    return THREE.MathUtils.lerp(BASE_FOV - 1.5 * amp, BASE_FOV, easeInOutCubic((m - 0.84) / 0.16))
  }

  if (mode === 'phase_burn') {
    // 38 -> 36.8 (core charge) -> 42.5 (shell wave climax) -> 38
    if (m < 0.14) return BASE_FOV - 1.2 * amp * easeInOutCubic(m / 0.14)
    if (m < 0.52) {
      return THREE.MathUtils.lerp(
        BASE_FOV - 1.2 * amp,
        BASE_FOV + 4.5 * amp,
        easeInOutCubic((m - 0.14) / 0.38),
      )
    }
    return THREE.MathUtils.lerp(BASE_FOV + 4.5 * amp, BASE_FOV, easeInOutCubic((m - 0.52) / 0.48))
  }

  if (mode === 'laser_print') {
    // 38 -> 41.5 (upward dissolve scan) -> hold apex -> 37.2 (print settle) -> 38
    if (m < 0.4) return THREE.MathUtils.lerp(BASE_FOV, BASE_FOV + 3.5 * amp, easeInOutCubic(m / 0.4))
    if (m < 0.55) return BASE_FOV + 3.5 * amp
    if (m < 0.88) {
      return THREE.MathUtils.lerp(
        BASE_FOV + 3.5 * amp,
        BASE_FOV - 0.8 * amp,
        easeInOutCubic((m - 0.55) / 0.33),
      )
    }
    return THREE.MathUtils.lerp(BASE_FOV - 0.8 * amp, BASE_FOV, easeInOutCubic((m - 0.88) / 0.12))
  }

  if (mode === 'counter_vortex') {
    // 38 -> 43.8 (armillary spread) -> 36.4 (3rd magnetic snap) -> 38
    if (m < 0.44) return THREE.MathUtils.lerp(BASE_FOV, BASE_FOV + 5.8 * amp, easeInOutCubic(m / 0.44))
    if (m < 0.6) {
      return THREE.MathUtils.lerp(
        BASE_FOV + 5.8 * amp,
        BASE_FOV + 4.6 * amp,
        easeInOutCubic((m - 0.44) / 0.16),
      )
    }
    if (m < 0.84) {
      return THREE.MathUtils.lerp(
        BASE_FOV + 4.6 * amp,
        BASE_FOV - 1.6 * amp,
        easeInOutCubic((m - 0.6) / 0.24),
      )
    }
    return THREE.MathUtils.lerp(BASE_FOV - 1.6 * amp, BASE_FOV, easeInOutCubic((m - 0.84) / 0.16))
  }

  if (mode === 'singularity') {
    // 38 -> 29.5 (gravitational swallow compression) -> 47.5 (supernova blast!) -> 38
    const compressed = BASE_FOV - 8.5 * amp
    const blast = BASE_FOV + 9.5 * amp
    if (m < 0.365) {
      const u = m / 0.365
      return THREE.MathUtils.lerp(BASE_FOV, compressed, easeInOutCubic(u))
    }
    if (m < 0.459) {
      const u = (m - 0.365) / 0.094
      return THREE.MathUtils.lerp(compressed, compressed - 0.6 * amp, easeInOutQuad(u))
    }
    if (m < 0.65) {
      const u = (m - 0.459) / 0.191
      return THREE.MathUtils.lerp(compressed - 0.6 * amp, blast, 1 - Math.pow(1 - u, 3.0))
    }
    return THREE.MathUtils.lerp(blast, BASE_FOV, easeInOutCubic((m - 0.65) / 0.35))
  }

  if (mode === 'constellation') {
    // 38 -> 45.5 (grand geodesic lattice panorama) -> 44.8 -> 38
    const wide = BASE_FOV + 7.5 * amp
    if (m < 0.3) return THREE.MathUtils.lerp(BASE_FOV, wide, 1 - Math.pow(1 - m / 0.3, 2.8))
    if (m < 0.62) return THREE.MathUtils.lerp(wide, wide - 0.6 * amp, easeInOutCubic((m - 0.3) / 0.32))
    return THREE.MathUtils.lerp(wide - 0.6 * amp, BASE_FOV, easeInOutCubic((m - 0.62) / 0.38))
  }

  if (mode === 'cascade') {
    // 38 -> 42.0 (blossom rain drift) -> 37.2 (reverse waterfall bloom) -> 38
    const drift = BASE_FOV + 4.0 * amp
    const settle = BASE_FOV - 0.8 * amp
    if (m < 0.39) return THREE.MathUtils.lerp(BASE_FOV, drift, easeInOutCubic(m / 0.39))
    if (m < 0.86) return THREE.MathUtils.lerp(drift, settle, easeInOutCubic((m - 0.39) / 0.47))
    return THREE.MathUtils.lerp(settle, BASE_FOV, easeInOutCubic((m - 0.86) / 0.14))
  }

  // rift_fold: 38 -> 44.0 (wings open) -> 43.2 (mirror flip) -> 36.6 (portal snap) -> 38
  const wingsFov = BASE_FOV + 6.0 * amp
  const snapFov = BASE_FOV - 1.4 * amp
  if (m < 0.32) return THREE.MathUtils.lerp(BASE_FOV, wingsFov, easeInOutCubic(m / 0.32))
  if (m < 0.64) return THREE.MathUtils.lerp(wingsFov, wingsFov - 0.8 * amp, easeInOutCubic((m - 0.32) / 0.32))
  if (m < 0.86) return THREE.MathUtils.lerp(wingsFov - 0.8 * amp, snapFov, easeInOutCubic((m - 0.64) / 0.22))
  return THREE.MathUtils.lerp(snapFov, BASE_FOV, easeInOutCubic((m - 0.86) / 0.14))
}

export interface FloraEngineCallbacks {
  onStatsChange?: (stats: FloraStats) => void
  onUserCameraStart?: () => void
  onUserCameraEnd?: () => void
}

export class FloraEngine {
  private readonly container: HTMLElement
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene: THREE.Scene
  private readonly camera: THREE.PerspectiveCamera
  private readonly controls: OrbitControls
  private readonly composer: EffectComposer
  private readonly hdrSanitizePass: ShaderPass
  private readonly bloomPass: UnrealBloomPass
  private readonly cinematicPass: ShaderPass
  private readonly textures: ProceduralTexturePack
  private readonly envs: StudioEnvironments
  private readonly cosmicBackdrop: CosmicBackdrop
  private readonly materials: FloraMaterialLibrary
  private readonly particles: FloraParticleSystems
  private readonly shockwave: ShockwaveEffect
  private readonly isSoftwareRenderer: boolean

  private readonly flowerRig = new THREE.Group()
  private readonly flowerHead = new THREE.Group()
  private readonly stamenGroup = new THREE.Group()
  private readonly anatomyWireGroup = new THREE.Group()
  private readonly polarRingsGroup = new THREE.Group()
  private readonly polarRingOuter: THREE.LineSegments
  private readonly polarRingInner: THREE.LineSegments
  private readonly petals: PetalNode[] = []
  private readonly disposableGeometries: THREE.BufferGeometry[] = []

  // Lighting rig + cursor-following specular fill light + deep-space backlight rim
  private readonly ambientLight: THREE.AmbientLight
  private readonly hemiLight: THREE.HemisphereLight
  private readonly keyLight: THREE.DirectionalLight
  private readonly rimCyanLight: THREE.PointLight
  private readonly rimVioletLight: THREE.PointLight
  private readonly rimGoldLight: THREE.PointLight
  private readonly heartLight: THREE.PointLight
  private readonly cursorLight: THREE.PointLight
  private readonly backRimLight: THREE.DirectionalLight

  // Reusable math objects (zero per-frame allocations)
  private readonly bgColorCurrent = new THREE.Color()
  private readonly bgColorTarget = new THREE.Color()
  private readonly tmpColor = new THREE.Color()
  private readonly tmpVec = new THREE.Vector3()
  private readonly tmpVec2 = new THREE.Vector3()
  private readonly camRight = new THREE.Vector3()
  private readonly camUp = new THREE.Vector3()
  private readonly camFwd = new THREE.Vector3()
  private readonly tmpSpherical = new THREE.Spherical()
  private readonly fog: THREE.FogExp2

  // Interactive & animation state
  private activeStyle: StyleId = 'celadon'
  private bloomTarget = 0.7
  private bloomCurrent = 0.7
  private elapsed = 0
  private lastTime = 0
  private rafId = 0
  private paceTimerId = 0
  private disposed = false

  // Unified 8-Mode Transition Choreography state
  private morphActive = false
  private activeMorphMode: TransitionMode = 'orbital'
  private morphElapsed = 10
  private morphDuration = BASE_MODE_DURATIONS.orbital
  private morphRadiusScale = 1.0
  private morphIsShuffle = false
  private morphSpinVel = 0
  private pendingEnvStyle: StyleId | null = null
  private envSwapDelay = 0
  private chromaticCurrent = 0
  private exposureSurgeCurrent = 0
  private flareStrengthCurrent = 0
  private phaseActiveLive = 0
  private phaseRadiusLive = 0
  private scanActiveLive = 0
  private scanYLive = -1.6
  private laserHoloBoostLive = 0
  private armillaryEchoFired: [boolean, boolean, boolean] = [false, false, false]

  // Cinematic Showcase camera flight state
  private cameraFlight: CameraFlightState | null = null

  // Pointer parallax & cursor specular fill light
  private pointerTargetX = 0
  private pointerTargetY = 0
  private pointerX = 0
  private pointerY = 0

  // Metrics & Chimera tracking
  private totalVertices = 0
  private surfaceCloudCount = 0
  private chimeraSeed = 'CANONICAL'
  private chimeraMixLabel = 'MGM 18 · MRC 09 · PRS 13'
  private readonly callbacks: FloraEngineCallbacks

  constructor(
    container: HTMLElement,
    initialStyle: StyleId,
    initialBloom: number,
    initialAutoRotate: boolean,
    callbacks: FloraEngineCallbacks = {},
  ) {
    this.container = container
    this.activeStyle = initialStyle
    this.bloomTarget = initialBloom
    this.bloomCurrent = initialBloom
    this.callbacks = callbacks

    const width = Math.max(1, container.clientWidth || window.innerWidth)
    const height = Math.max(1, container.clientHeight || window.innerHeight)

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    })

    const gl = this.renderer.getContext()
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info')
    const rendererInfo = debugExt
      ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) ?? '')
      : String(gl.getParameter(gl.RENDERER) ?? '')
    this.isSoftwareRenderer = /swiftshader|llvmpipe|lavapipe|microsoft basic render/i.test(rendererInfo)

    const pixelRatio = this.isSoftwareRenderer ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)

    this.renderer.setPixelRatio(pixelRatio)
    this.renderer.setSize(width, height, false)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = STYLES[initialStyle].exposure
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.transmissionResolutionScale = 0.35

    const canvas = this.renderer.domElement
    canvas.id = 'flora-webgl-canvas'
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    canvas.style.display = 'block'
    this.container.appendChild(canvas)

    this.scene = new THREE.Scene()
    const styleDef = STYLES[initialStyle]
    this.bgColorCurrent.set(styleDef.background)
    this.bgColorTarget.set(styleDef.background)
    this.scene.background = this.bgColorCurrent
    this.fog = new THREE.FogExp2(this.bgColorCurrent.getHex(), styleDef.fogDensity)
    this.scene.fog = this.fog

    // Sculptural telephoto camera initialized from the active style's signature preset
    this.camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 120)
    this.camera.position.set(...styleDef.cameraPreset.position)

    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.055
    this.controls.enablePan = false
    this.controls.minDistance = 3.8
    this.controls.maxDistance = 12.2
    this.controls.minPolarAngle = 0.16
    this.controls.maxPolarAngle = Math.PI * 0.78
    this.controls.autoRotate = initialAutoRotate
    this.controls.autoRotateSpeed = 0.58
    this.controls.target.set(...styleDef.cameraPreset.target)
    this.controls.update()
    this.controls.addEventListener('start', this.handleControlsStart)
    this.controls.addEventListener('end', this.handleControlsEnd)

    // Procedural studio environments, deep-space backdrop & textures (100% local code)
    this.textures = createProceduralTexturePack()
    this.envs = createStudioEnvironments(this.renderer)
    this.cosmicBackdrop = createCosmicBackdrop(initialStyle)
    this.cosmicBackdrop.setPixelRatio(pixelRatio)
    this.scene.add(this.cosmicBackdrop.group)

    this.materials = createFloraMaterials(this.textures, this.envs)
    this.materials.uniforms.uPixelRatio.value = pixelRatio
    this.materials.uniforms.uFlashColor.value.set(styleDef.flashHex)
    this.scene.environment = this.envs.celadonEnv

    // Lighting rig
    const L = styleDef.lights
    const initBackdrop = BACKDROP_CONFIGS[initialStyle]
    this.ambientLight = new THREE.AmbientLight(L.ambientColor, L.ambientIntensity)
    this.hemiLight = new THREE.HemisphereLight(L.hemiSkyColor, L.hemiGroundColor, L.hemiIntensity)
    this.keyLight = new THREE.DirectionalLight(L.keyColor, L.keyIntensity)
    this.keyLight.position.set(...L.keyPos)

    this.rimCyanLight = new THREE.PointLight(L.rimCyanColor, L.rimCyanIntensity, 22, 1.35)
    this.rimCyanLight.position.set(...L.rimCyanPos)
    this.rimVioletLight = new THREE.PointLight(L.rimVioletColor, L.rimVioletIntensity, 22, 1.35)
    this.rimVioletLight.position.set(...L.rimVioletPos)
    this.rimGoldLight = new THREE.PointLight(L.rimGoldColor, L.rimGoldIntensity, 22, 1.35)
    this.rimGoldLight.position.set(...L.rimGoldPos)

    this.heartLight = new THREE.PointLight(L.heartColor, L.heartIntensity, 10, 1.0)
    this.heartLight.position.set(0, 1.45, 0)

    // Hidden soft mouse-following interactive specular fill light
    this.cursorLight = new THREE.PointLight(
      styleDef.cursorLightHex,
      styleDef.cursorLightIntensity,
      9.5,
      1.35,
    )
    this.cursorLight.position.set(0, 1.4, 3.2)

    // Camera-tracked deep-space backlight rim matching the cosmic halo behind the flower
    this.backRimLight = new THREE.DirectionalLight(
      initBackdrop.backRimColor,
      initBackdrop.backRimIntensity,
    )
    this.backRimLight.position.set(0, 2.2, -6.5)

    this.scene.add(
      this.ambientLight,
      this.hemiLight,
      this.keyLight,
      this.rimCyanLight,
      this.rimVioletLight,
      this.rimGoldLight,
      this.heartLight,
      this.cursorLight,
      this.backRimLight,
    )

    // Assemble procedural botanical sculpture elevated cleanly above bottom HUD console
    this.flowerRig.position.set(0, 0.36, 0)
    this.flowerRig.add(this.flowerHead)
    this.scene.add(this.flowerRig)

    this.buildFlowerAnatomy()

    // 3D radial Morph Shockwave Ring & stardust burst
    this.shockwave = createShockwaveEffect()
    this.shockwave.setPixelRatio(pixelRatio)
    this.scene.add(this.shockwave.group)

    // Polar measurement rings for Telemetry & Chimera
    const outerRingGeo = createPolarRingGeometry(3.38, 72, true)
    const innerRingGeo = createPolarRingGeometry(2.54, 48, false)
    this.disposableGeometries.push(outerRingGeo, innerRingGeo)

    this.polarRingOuter = new THREE.LineSegments(outerRingGeo, this.materials.polarRingOuter)
    this.polarRingOuter.rotation.x = 0.22
    this.polarRingOuter.rotation.z = -0.14

    this.polarRingInner = new THREE.LineSegments(innerRingGeo, this.materials.polarRingInner)
    this.polarRingInner.rotation.x = -0.34
    this.polarRingInner.rotation.z = 0.26

    this.polarRingsGroup.position.set(0, 0.68, 0)
    this.polarRingsGroup.add(this.polarRingOuter, this.polarRingInner)
    this.scene.add(this.polarRingsGroup)

    // GPU-accelerated atmospheric particle systems
    this.particles = createParticleSystems(this.textures, this.materials.mercuryDroplet)
    this.particles.setPixelRatio(pixelRatio)
    this.scene.add(this.particles.group)

    // Post-processing with NaN/Inf/firefly sanitizer right before half-res UnrealBloomPass
    const supportsHalfFloatRT = this.renderer.capabilities.isWebGL2
      ? Boolean(
          this.renderer.extensions.get('EXT_color_buffer_float') ||
            this.renderer.extensions.get('EXT_color_buffer_half_float'),
        )
      : Boolean(this.renderer.extensions.get('EXT_color_buffer_half_float'))

    const rt = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * pixelRatio)),
      Math.max(1, Math.floor(height * pixelRatio)),
      {
        type: supportsHalfFloatRT ? THREE.HalfFloatType : THREE.UnsignedByteType,
        samples: 0,
      },
    )
    this.composer = new EffectComposer(this.renderer, rt)
    this.composer.setPixelRatio(pixelRatio)
    this.composer.setSize(width, height)

    const renderPass = new RenderPass(this.scene, this.camera)
    this.hdrSanitizePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        varying vec2 vUv;
        void main() {
          vec4 c = texture2D(tDiffuse, vUv);
          vec3 rgb = c.rgb;
          float rOk = (rgb.r >= 0.0 && rgb.r <= 65000.0) ? rgb.r : 0.0;
          float gOk = (rgb.g >= 0.0 && rgb.g <= 65000.0) ? rgb.g : 0.0;
          float bOk = (rgb.b >= 0.0 && rgb.b <= 65000.0) ? rgb.b : 0.0;
          vec3 safeRgb = min(vec3(rOk, gOk, bOk), vec3(8.5));
          gl_FragColor = vec4(safeRgb, clamp(c.a, 0.0, 1.0));
        }
      `,
    })

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
      styleDef.bloomStrength,
      styleDef.bloomRadius,
      styleDef.bloomThreshold,
    )

    // Cinematic transient post-FX: edge radial chromatic aberration + exposure surge + anamorphic streak
    // (100% single-tap bypass when idle for razor-sharp zero-overhead rest frames)
    this.cinematicPass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uChromatic: { value: 0.0 },
        uExposureSurge: { value: 0.0 },
        uFlareStrength: { value: 0.0 },
        uFlareColor: { value: new THREE.Color(styleDef.flashHex) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uChromatic;
        uniform float uExposureSurge;
        uniform float uFlareStrength;
        uniform vec3 uFlareColor;
        varying vec2 vUv;
        void main() {
          if (uChromatic <= 0.00005 && uExposureSurge <= 0.0005 && uFlareStrength <= 0.002) {
            gl_FragColor = texture2D(tDiffuse, vUv);
            return;
          }
          vec3 col;
          float alpha;
          if (uChromatic > 0.00005) {
            vec2 dir = vUv - vec2(0.5);
            float dist = length(dir);
            float edgeMask = smoothstep(0.16, 0.76, dist);
            vec2 radial = dir / max(dist, 0.0001);
            float shift = uChromatic * edgeMask;
            vec2 pushUv = clamp(vUv - dir * (shift * 1.15), vec2(0.001), vec2(0.999));
            vec2 uvR = clamp(pushUv + radial * shift, vec2(0.001), vec2(0.999));
            vec2 uvB = clamp(pushUv - radial * shift, vec2(0.001), vec2(0.999));
            float r = texture2D(tDiffuse, uvR).r;
            vec4 gSample = texture2D(tDiffuse, pushUv);
            float b = texture2D(tDiffuse, uvB).b;
            col = vec3(r, gSample.g, b);
            alpha = gSample.a;
          } else {
            vec4 baseSample = texture2D(tDiffuse, vUv);
            col = baseSample.rgb;
            alpha = baseSample.a;
          }

          // Transient cinematic exposure surge on dark-mode transition climax
          col *= (1.0 + uExposureSurge);

          // Silky centered horizontal anamorphic lens streak passing through the flower heart
          if (uFlareStrength > 0.002) {
            float dy = abs(vUv.y - 0.51);
            float dx = abs(vUv.x - 0.5);
            float wideStreak = exp(-dy * 26.0) * exp(-dx * 3.1);
            float coreStreak = exp(-dy * 88.0) * exp(-dx * 1.95);
            float coreBloom = exp(-(dx * dx * 18.0 + dy * dy * 42.0));
            float flareMask = wideStreak * 0.55 + coreStreak * 0.85 + coreBloom * 0.35;
            col += uFlareColor * flareMask * uFlareStrength;
          }

          gl_FragColor = vec4(col, alpha);
        }
      `,
    })

    const outputPass = new OutputPass()
    this.composer.addPass(renderPass)
    this.composer.addPass(this.hdrSanitizePass)
    this.composer.addPass(this.bloomPass)
    this.composer.addPass(this.cinematicPass)
    this.composer.addPass(outputPass)

    // Pre-compile all 5 petal material programs + all 4 transition FX suites on hardware GPUs
    if (!this.isSoftwareRenderer) {
      this.warmUpShaders()
    }

    // Apply initial materials immediately
    this.applyStyleImmediate(initialStyle)
    this.emitStats()

    // Event bindings
    window.addEventListener('resize', this.handleResize)
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true })

    this.lastTime = performance.now()
    this.rafId = requestAnimationFrame(this.loop)
  }

  private warmUpShaders(): void {
    this.shockwave.setWarmUpVisible(true)
    for (let i = 0; i < ALL_ARCHETYPES.length && i < this.petals.length; i++) {
      this.petals[i].mesh.material = this.materials.petals[ALL_ARCHETYPES[i]]
      this.petals[i].wireMesh.visible = true
      this.petals[i].points.visible = true
    }
    this.renderer.compile(this.scene, this.camera)
    this.shockwave.setWarmUpVisible(false)
    for (let i = 0; i < ALL_ARCHETYPES.length && i < this.petals.length; i++) {
      this.petals[i].wireMesh.visible = false
      this.petals[i].points.visible = false
    }
  }

  private trackGeometry(geo: THREE.BufferGeometry): THREE.BufferGeometry {
    this.disposableGeometries.push(geo)
    const pos = geo.getAttribute('position')
    if (pos) {
      this.totalVertices += pos.count
    }
    return geo
  }

  private buildFlowerAnatomy(): void {
    // 1. Gently curved botanical stem
    const stemGeo = this.trackGeometry(createStemGeometry())
    const stemMesh = new THREE.Mesh(stemGeo, this.materials.stem)
    this.flowerHead.add(stemMesh)

    // 2. Sculpted receptacle cup + 5 merged calyx sepals
    const recGeo = this.trackGeometry(createReceptacleGeometry())
    const recMesh = new THREE.Mesh(recGeo, this.materials.calyx)
    this.flowerHead.add(recMesh)

    const sepalGeos: THREE.BufferGeometry[] = []
    const sepalMat4 = new THREE.Matrix4()
    const sepalQuat = new THREE.Quaternion()
    const sepalEuler = new THREE.Euler()
    const sepalPos = new THREE.Vector3()
    const unitScale = new THREE.Vector3(1, 1, 1)

    for (let i = 0; i < 5; i++) {
      const sg = createCalyxSepalGeometry(i * 0.37 + 0.12)
      const a = (i / 5) * Math.PI * 2 + 0.3
      sepalPos.set(Math.cos(a) * 0.44, -0.14, Math.sin(a) * 0.44)
      sepalEuler.set(1.72, Math.atan2(Math.cos(a), Math.sin(a)), 0, 'YXZ')
      sepalQuat.setFromEuler(sepalEuler)
      sepalMat4.compose(sepalPos, sepalQuat, unitScale)
      sg.applyMatrix4(sepalMat4)
      sepalGeos.push(sg)
    }
    const mergedSepalsGeo = this.trackGeometry(mergeIndexedGeometries(sepalGeos))
    for (const sg of sepalGeos) sg.dispose()
    const sepalsMesh = new THREE.Mesh(mergedSepalsGeo, this.materials.calyx)
    this.flowerHead.add(sepalsMesh)

    // Subtle cyan wireframe echo over receptacle, calyx sepals, and stem (Telemetry / Chimera)
    const recWire = new THREE.Mesh(recGeo, this.materials.anatomyWireframe)
    recWire.scale.setScalar(1.005)
    const sepalsWire = new THREE.Mesh(mergedSepalsGeo, this.materials.anatomyWireframe)
    sepalsWire.scale.setScalar(1.005)
    const stemWire = new THREE.Mesh(stemGeo, this.materials.anatomyWireframe)
    stemWire.scale.setScalar(1.008)
    this.anatomyWireGroup.add(recWire, sepalsWire, stemWire)
    this.anatomyWireGroup.visible = false
    this.flowerHead.add(this.anatomyWireGroup)

    // 3. Central pistil dome + 28 merged stamen filaments + 28 instanced pole-free anthers
    const pistilGeo = this.trackGeometry(createPistilGeometry())
    const pistilMesh = new THREE.Mesh(pistilGeo, this.materials.pistil)
    this.stamenGroup.add(pistilMesh)

    const stamens = buildStamensData(28)
    const filamentGeos = stamens.map((s) => s.filamentGeo)
    const mergedFilamentsGeo = this.trackGeometry(mergeIndexedGeometries(filamentGeos))
    for (const fg of filamentGeos) fg.dispose()
    const filamentsMesh = new THREE.Mesh(mergedFilamentsGeo, this.materials.filament)
    this.stamenGroup.add(filamentsMesh)

    const antherGeo = this.trackGeometry(createAntherGeometry())
    const antherInstanced = new THREE.InstancedMesh(antherGeo, this.materials.anther, stamens.length)
    const up = new THREE.Vector3(0, 1, 0)
    const q = new THREE.Quaternion()
    const m = new THREE.Matrix4()
    for (let i = 0; i < stamens.length; i++) {
      q.setFromUnitVectors(up, stamens[i].tipDirection)
      m.compose(stamens[i].tipPosition, q, unitScale)
      antherInstanced.setMatrixAt(i, m)
    }
    antherInstanced.instanceMatrix.needsUpdate = true
    this.stamenGroup.add(antherInstanced)
    this.flowerHead.add(this.stamenGroup)

    // 4. 40 high-subdivision petals in strict golden-angle (137.507764 deg) phyllotaxis
    const specs = buildPhyllotaxisSpecs()
    const latticeNodes = buildFibonacciLatticeNodes(specs.length, FIBONACCI_LATTICE_RADIUS)
    for (const spec of specs) {
      const petalGeo = this.trackGeometry(
        createPetalGeometry({
          length: spec.length,
          maxWidth: spec.maxWidth,
          cupDepth: spec.cupDepth,
          inwardCurl: spec.inwardCurl,
          tipReflex: spec.tipReflex,
          seed: spec.seed,
          petalIndex: spec.index,
        }),
      )

      const cloudGeo = createPetalPointCloudGeometry(petalGeo)
      this.disposableGeometries.push(cloudGeo)
      const cloudPos = cloudGeo.getAttribute('position')
      if (cloudPos) {
        this.surfaceCloudCount += cloudPos.count
      }

      const pivot = new THREE.Group()
      pivot.position.set(Math.sin(spec.angle) * spec.radius, spec.yOffset, Math.cos(spec.angle) * spec.radius)
      pivot.rotation.y = spec.angle

      const tiltGroup = new THREE.Group()
      pivot.add(tiltGroup)

      const mesh = new THREE.Mesh(petalGeo, this.materials.petals.celadon)
      const wireMesh = new THREE.Mesh(petalGeo, this.materials.wireframe)
      wireMesh.scale.setScalar(1.003)
      wireMesh.visible = false

      const points = new THREE.Points(cloudGeo, this.materials.pointCloud)
      points.visible = false

      tiltGroup.add(mesh, wireMesh, points)
      this.flowerHead.add(pivot)

      const armillaryTier: 0 | 1 | 2 = spec.tier <= 1 ? 0 : spec.tier === 2 ? 1 : 2
      const wingSign: 1 | -1 = Math.sin(spec.angle) >= 0 ? 1 : -1
      const dropJitter = Math.sin(spec.seed * 31.7 + spec.index * 1.9) * 0.5 + 0.5
      this.petals.push({
        spec,
        pivot,
        tiltGroup,
        mesh,
        wireMesh,
        points,
        currentArchetype: 'celadon',
        pendingArchetype: null,
        scatterR: 0,
        scatterY: 0,
        scatterX: 0,
        scatterZ: 0,
        orbitAngle: 0,
        yawOffset: 0,
        flipAngle: 0,
        scatterPitch: 0,
        scatterRoll: 0,
        petalScale: 1.0,
        startR: 0,
        startY: 0,
        startX: 0,
        startZ: 0,
        startOrbit: 0,
        endOrbit: TWO_PI,
        startYaw: 0,
        startFlip: 0,
        startPitch: 0,
        startRoll: 0,
        startScale: 1.0,
        targetR: 0,
        targetY: 0,
        targetX: 0,
        targetZ: 0,
        targetPitch: 0,
        targetRoll: 0,
        petalDist: 0.35 + (spec.index / 39) * 2.45,
        petalPrintY: 0.4,
        laserTierLiftY: THREE.MathUtils.lerp(0.52, 0.18, spec.tierNorm),
        armillaryTier,
        wingSign,
        latticeNode: latticeNodes[spec.index],
        cascadeDropY: -2.4 - dropJitter * 0.8,
        scanLifted: false,
        burstFlashed: false,
        detachStart: 0.18,
        detachEnd: 0.65,
        flipStart: 0.52,
        flipEnd: 0.76,
        returnStart: 0.96,
        returnEnd: 1.55,
        morphWave: 0,
        swapFlash: 0,
        landImpulse: 0,
        landAmp: 1.0,
        landTriggered: true,
      })
    }
  }

  private getCanonicalChimeraArchetype(tier: number): MaterialArchetype {
    if (tier >= 3) return 'magma'
    if (tier === 2) return 'mercury'
    return 'prism'
  }

  private applyEnvForStyle(styleId: StyleId): void {
    if (styleId === 'celadon') {
      this.scene.environment = this.envs.celadonEnv
    } else if (styleId === 'mercury') {
      this.scene.environment = this.envs.mercuryEnv
    } else if (styleId === 'prism') {
      this.scene.environment = this.envs.prismEnv
    } else {
      // Isolated dark low-key studio for telemetry, magma, and chimera anatomy
      this.scene.environment = this.envs.darkStudioEnv
    }
  }

  private applyStyleImmediate(styleId: StyleId): void {
    const def = STYLES[styleId]
    const bd = BACKDROP_CONFIGS[styleId]
    this.applyEnvForStyle(styleId)
    this.cosmicBackdrop.applyImmediate(styleId, this.camera, this.controls.target)
    this.backRimLight.color.set(bd.backRimColor)
    this.backRimLight.intensity = bd.backRimIntensity
    this.camera.getWorldDirection(this.camFwd)
    this.backRimLight.position
      .copy(this.controls.target)
      .addScaledVector(this.camFwd, 6.5)
    this.backRimLight.position.y += 2.2

    this.materials.uniforms.uWireframeOpacity.value = def.wireframeOpacity
    this.materials.uniforms.uPointCloudOpacity.value = def.pointCloudOpacity
    this.materials.uniforms.uPolarRingOpacity.value = def.polarRingsOpacity
    this.materials.uniforms.uMercuryWaveAmp.value = def.mercuryWaveAmp
    this.materials.uniforms.uFlashColor.value.set(def.flashHex)
    this.cinematicPass.uniforms['uFlareColor'].value.set(def.flashHex)
    this.materials.polarRingOuter.opacity = def.polarRingsOpacity * 0.44
    this.materials.polarRingInner.opacity = def.polarRingsOpacity * 0.3

    for (const p of this.petals) {
      const archetype: MaterialArchetype =
        styleId === 'chimera' ? this.getCanonicalChimeraArchetype(p.spec.tier) : styleId
      p.currentArchetype = archetype
      p.pendingArchetype = null
      p.mesh.material = this.materials.petals[archetype]
    }
    this.syncAnatomyImmediate(styleId)
  }

  private syncAnatomyImmediate(styleId: StyleId): void {
    const theme = ANATOMY_THEMES[styleId]
    this.materials.stem.color.copy(theme.stemColor)
    this.materials.stem.roughness = theme.roughness
    this.materials.stem.metalness = theme.metalness
    this.materials.stem.clearcoat = theme.clearcoat
    this.materials.stem.envMapIntensity = theme.envMapIntensity
    this.materials.stem.bumpScale = theme.bumpScale
    this.materials.stem.emissive.copy(theme.stemEmissive)
    this.materials.stem.emissiveIntensity = theme.stemEmissiveIntensity

    this.materials.calyx.color.copy(theme.calyxColor)
    this.materials.calyx.roughness = theme.roughness
    this.materials.calyx.metalness = theme.metalness
    this.materials.calyx.clearcoat = theme.clearcoat
    this.materials.calyx.envMapIntensity = theme.envMapIntensity
    this.materials.calyx.bumpScale = theme.bumpScale
    this.materials.calyx.emissive.copy(theme.calyxEmissive)
    this.materials.calyx.emissiveIntensity = theme.calyxEmissiveIntensity

    this.materials.anatomyWireframe.opacity = theme.anatomyWireOpacity
    this.anatomyWireGroup.visible = theme.anatomyWireOpacity > 0.005

    this.materials.pistil.color.copy(theme.pistilColor)
    this.materials.pistil.emissive.copy(theme.pistilEmissive)
    this.materials.pistil.emissiveIntensity = theme.pistilEmissiveIntensity
    this.materials.pistil.envMapIntensity = theme.envMapIntensity
    this.materials.filament.color.copy(theme.filamentColor)
    this.materials.anther.color.copy(theme.antherColor)
    this.materials.anther.emissive.copy(theme.antherEmissive)
    this.materials.anther.emissiveIntensity = theme.antherEmissiveIntensity
  }

  /**
   * Unified 8-Mode Master Cinematic Transition Launcher:
   *  1. orbital        — 4-stage 3D golden-angle orbital petal ring + 360° bullet-time flip (1.65s)
   *  2. phase_burn     — 3D organic noise energy sphere wave erosion + enhanced surge (1.50s)
   *  3. laser_print    — Upward holographic LiDAR dissolve + tiered hover -> downward print (1.60s)
   *  4. counter_vortex — 3-tier armillary counter-rotating rings + 3-stage magnetic snap (1.55s)
   *  5. singularity    — Gravitational swallow into event horizon -> supernova origami bloom (1.70s)
   *  6. constellation  — 40-node golden Fibonacci 3D lattice + meridian aurora sweep (1.75s)
   *  7. cascade        — Aerodynamic crosswind blossom fall -> reverse-waterfall spiral rebirth (1.75s)
   *  8. rift_fold      — Vertical dimensional portal + left/right wings 180° mirror flip (1.65s)
   *
   * Always snapshots every petal's full 3D position, orientation, and scale so interrupting
   * ANY mode mid-flight transitions smoothly with zero teleportation or shader residue.
   */
  private launchTransition(
    styleId: StyleId,
    mode: TransitionMode,
    durationSec: number,
    radiusScale: number,
    isShuffle: boolean,
    resolveArchetype: (petal: PetalNode, index: number) => MaterialArchetype,
  ): void {
    const def = STYLES[styleId]
    const timeScale = durationSec / BASE_MODE_DURATIONS[mode]

    this.morphActive = true
    this.activeMorphMode = mode
    this.morphElapsed = 0
    this.morphDuration = durationSec
    this.morphRadiusScale = radiusScale
    this.morphIsShuffle = isShuffle
    this.armillaryEchoFired = [false, false, false]

    this.materials.uniforms.uFlashColor.value.set(def.flashHex)
    this.cinematicPass.uniforms['uFlareColor'].value.set(def.flashHex)

    if (mode === 'phase_burn') {
      this.materials.uniforms.uPhaseColor.value.set(def.flashHex)
      this.materials.uniforms.uPhaseIsLight.value = def.isLight ? 1.0 : 0.0
      this.phaseRadiusLive = 0.0
      this.morphSpinVel = 1.15
      this.envSwapDelay = 0.48 * timeScale
    } else if (mode === 'laser_print') {
      this.materials.uniforms.uScanColor.value.set(def.shockwaveHex)
      this.materials.uniforms.uScanIsLight.value = def.isLight ? 1.0 : 0.0
      this.scanYLive = -1.6
      this.morphSpinVel = 0.72
      this.envSwapDelay = 0.68 * timeScale
    } else if (mode === 'counter_vortex') {
      this.morphSpinVel = 0.65
      this.envSwapDelay = 0.62 * timeScale
    } else if (mode === 'singularity') {
      this.morphSpinVel = 0.92
      this.envSwapDelay = 0.66 * timeScale
    } else if (mode === 'constellation') {
      this.morphSpinVel = 0.0
      this.envSwapDelay = 0.78 * timeScale
    } else if (mode === 'cascade') {
      this.morphSpinVel = 0.55
      this.envSwapDelay = 0.69 * timeScale
    } else if (mode === 'rift_fold') {
      this.morphSpinVel = 0.0
      this.envSwapDelay = 0.68 * timeScale
    } else {
      this.morphSpinVel = isShuffle ? 1.55 : 2.05
      this.envSwapDelay = 0.64 * timeScale
    }

    this.pendingEnvStyle = styleId
    this.shockwave.trigger(mode, def.shockwaveHex, def.flashHex, def.isLight, durationSec, radiusScale)

    const maxIdx = Math.max(1, this.petals.length - 1)

    for (let i = 0; i < this.petals.length; i++) {
      const p = this.petals[i]
      const idxNorm = i / maxIdx
      const tierNorm = p.spec.tierNorm

      // Seamless full-3D live-state snapshot (zero discontinuity if interrupted from ANY mode!)
      const normOrbit = ((p.orbitAngle % TWO_PI) + TWO_PI) % TWO_PI
      const normFlip = ((p.flipAngle % TWO_PI) + TWO_PI) % TWO_PI
      const normYaw = normalizeSignedAngle(p.yawOffset)
      p.orbitAngle = normOrbit
      p.flipAngle = normFlip
      p.yawOffset = normYaw

      p.startR = p.scatterR
      p.startY = p.scatterY
      p.startX = p.scatterX
      p.startZ = p.scatterZ
      p.startOrbit = normOrbit
      p.startYaw = normYaw
      p.startFlip = normFlip
      p.startPitch = p.scatterPitch
      p.startRoll = p.scatterRoll
      p.startScale = p.petalScale
      p.scanLifted = false
      p.burstFlashed = false
      p.landTriggered = false
      p.landAmp = mode === 'phase_burn' ? 1.45 : 1.0
      p.pendingArchetype = resolveArchetype(p, i)

      const restTilt = THREE.MathUtils.lerp(p.spec.closedTilt, p.spec.openTilt, this.bloomCurrent)
      p.petalPrintY = THREE.MathUtils.clamp(
        0.36 + p.spec.yOffset + Math.cos(restTilt) * p.spec.length * 0.56 + (1 - tierNorm) * 0.35,
        -0.15,
        1.95,
      )
      p.petalDist = THREE.MathUtils.lerp(0.35, 2.8, idxNorm * 0.72 + tierNorm * 0.28)
      p.targetX = 0
      p.targetZ = 0

      if (mode === 'orbital') {
        p.endOrbit = normOrbit > Math.PI * 0.85 ? TWO_PI * 2 : TWO_PI
        const jitterR = Math.sin(p.spec.seed * 19.3 + i * 2.17) * 0.5 + 0.5
        const innerR = 1.35 + jitterR * 0.72
        const outerR = 2.2 + jitterR * 0.98
        p.targetR = THREE.MathUtils.lerp(innerR, outerR, tierNorm) * radiusScale

        const waveY = Math.sin(p.spec.angle * 2.0 + tierNorm * 2.6 + i * 0.18)
        const rawY = THREE.MathUtils.lerp(0.86, -0.14, tierNorm) + waveY * (0.28 + tierNorm * 0.24)
        p.targetY = THREE.MathUtils.clamp(rawY, -0.55, 1.25) * radiusScale

        p.targetPitch =
          THREE.MathUtils.lerp(-0.42, -0.18, tierNorm) + Math.cos(p.spec.angle * 2.0 + i) * 0.16
        p.targetRoll = Math.sin(p.spec.angle * 3.0 + p.spec.seed * 6.0) * 0.36

        p.detachStart = (0.18 + idxNorm * 0.14) * timeScale
        p.detachEnd = (0.58 + idxNorm * 0.14) * timeScale
        p.flipStart = (0.5 + i * 0.0102) * timeScale
        p.flipEnd = p.flipStart + 0.24 * timeScale
        p.returnStart = (0.94 + idxNorm * 0.14) * timeScale
        p.returnEnd = (1.44 + idxNorm * 0.21) * timeScale
      } else if (mode === 'counter_vortex') {
        const tg = p.armillaryTier
        if (tg === 0) {
          p.targetY = 0.95 * radiusScale
          p.targetR = 0.38 * radiusScale
          p.endOrbit = TWO_PI + (normOrbit > Math.PI ? TWO_PI : 0)
          p.flipStart = 0.41 * timeScale
          p.flipEnd = 0.63 * timeScale
          p.returnStart = 0.78 * timeScale
          p.returnEnd = 1.12 * timeScale
        } else if (tg === 1) {
          p.targetY = 0.1 * radiusScale
          p.targetR = 0.72 * radiusScale
          p.endOrbit = -TWO_PI + (normOrbit > Math.PI ? TWO_PI : 0)
          p.flipStart = 0.51 * timeScale
          p.flipEnd = 0.73 * timeScale
          p.returnStart = 0.9 * timeScale
          p.returnEnd = 1.24 * timeScale
        } else {
          p.targetY = -0.58 * radiusScale
          p.targetR = 0.92 * radiusScale
          p.endOrbit = TWO_PI + (normOrbit > Math.PI ? TWO_PI : 0)
          p.flipStart = 0.61 * timeScale
          p.flipEnd = 0.83 * timeScale
          p.returnStart = 1.02 * timeScale
          p.returnEnd = 1.38 * timeScale
        }
        p.targetPitch = tg === 0 ? -0.18 : tg === 1 ? 0.06 : 0.2
        p.targetRoll = (tg === 1 ? -1 : 1) * 0.22
        p.detachStart = 0.0
        p.detachEnd = 0.46 * timeScale
      } else if (mode === 'singularity') {
        // Outer petals pulled into event horizon first; inner petals burst out first on supernova!
        p.endOrbit = normOrbit + TWO_PI * 1.15
        p.targetR = -p.spec.radius
        p.targetY = 0.19 - p.spec.yOffset
        p.targetPitch = -0.78
        p.targetRoll = 0.92
        p.detachStart = (1 - idxNorm) * 0.12 * timeScale
        p.detachEnd = (0.44 + (1 - idxNorm) * 0.16) * timeScale
        p.flipStart = 0.66 * timeScale
        p.flipEnd = 0.78 * timeScale
        p.returnStart = (0.78 + idxNorm * 0.1) * timeScale
        p.returnEnd = (1.38 + idxNorm * 0.3) * timeScale
      } else if (mode === 'constellation') {
        // Straight-line fly-out onto 40 Golden-Fibonacci sphere lattice vertices (radius 2.85)
        const R = FIBONACCI_LATTICE_RADIUS * radiusScale
        const node = p.latticeNode
        p.endOrbit = normOrbit > Math.PI ? TWO_PI : 0
        p.targetR = node.ringR * R - p.spec.radius
        p.targetY = 0.19 + node.yNorm * R - p.spec.yOffset
        const outwardPolar = Math.acos(THREE.MathUtils.clamp(node.yNorm, -1, 1))
        p.targetPitch = outwardPolar - restTilt
        p.targetRoll = 0
        p.detachStart = idxNorm * 0.05 * timeScale
        p.detachEnd = (0.44 + idxNorm * 0.08) * timeScale
        p.flipStart = (0.52 + node.lonNorm * 0.52) * timeScale
        p.flipEnd = p.flipStart + 0.14 * timeScale
        p.returnStart = (1.08 + idxNorm * 0.14) * timeScale
        p.returnEnd = (1.48 + idxNorm * 0.25) * timeScale
      } else if (mode === 'cascade') {
        // Outer petals drift down first in diagonal crosswind; inner petals spiral up first in reverse waterfall
        const windA = Math.sin(p.spec.seed * 17.3 + i * 2.1) * 0.5 + 0.5
        const windB = Math.cos(p.spec.seed * 23.1 + i * 1.7) * 0.5 + 0.5
        p.endOrbit = normOrbit > Math.PI ? TWO_PI : 0
        p.targetR = -p.spec.radius
        p.targetX = (Math.sin(p.spec.angle) * (0.45 + tierNorm * 0.85) + 0.8 + windA * 1.15) * radiusScale
        p.targetZ = (Math.cos(p.spec.angle) * (0.45 + tierNorm * 0.85) - 0.35 + (windB - 0.5) * 1.05) * radiusScale
        p.targetY = p.cascadeDropY - p.spec.yOffset
        p.targetPitch = 0.62
        p.targetRoll = (windA - 0.5) * 1.1
        p.detachStart = (1 - idxNorm) * 0.14 * timeScale
        p.detachEnd = (0.52 + (1 - idxNorm) * 0.16) * timeScale
        p.flipStart = 0.69 * timeScale
        p.flipEnd = 0.76 * timeScale
        p.returnStart = (0.76 + idxNorm * 0.16) * timeScale
        p.returnEnd = (1.46 + idxNorm * 0.28) * timeScale
      } else if (mode === 'rift_fold') {
        // Symmetric Left (-X) & Right (+X) sculpted feathered wings spanning ±1.4 .. ±2.8
        p.endOrbit = normOrbit > Math.PI ? TWO_PI : 0
        p.targetR = -p.spec.radius
        p.targetX = p.wingSign * THREE.MathUtils.lerp(1.4, 2.8, 0.22 * idxNorm + 0.78 * tierNorm) * radiusScale
        p.targetY =
          (0.62 - tierNorm * 0.92 + Math.cos(p.spec.angle * 2.0) * 0.3) * radiusScale - p.spec.yOffset
        p.targetZ =
          Math.cos(p.spec.angle) * (0.42 + tierNorm * 0.55) * radiusScale - Math.abs(p.targetX) * 0.14
        p.targetPitch = -0.22 + tierNorm * 0.18
        p.targetRoll = -p.wingSign * (0.4 + tierNorm * 0.24)
        const axisDistNorm = THREE.MathUtils.clamp(
          (Math.abs(p.targetX) / Math.max(0.2, radiusScale) - 1.4) / 1.4,
          0,
          1,
        )
        p.detachStart = 0.0
        p.detachEnd = (0.48 + axisDistNorm * 0.06) * timeScale
        p.flipStart = (0.64 + axisDistNorm * 0.16) * timeScale
        p.flipEnd = p.flipStart + 0.16 * timeScale
        p.returnStart = (1.06 + (1 - axisDistNorm) * 0.08) * timeScale
        p.returnEnd = (1.48 + axisDistNorm * 0.16) * timeScale
      } else {
        // phase_burn & laser_print: smoothly unwind any lingering spatial offset back to resting crown
        p.endOrbit = normOrbit > Math.PI ? TWO_PI : 0
        p.targetR = 0
        p.targetY = 0
        p.targetPitch = 0
        p.targetRoll = 0
      }
    }
  }

  public setStyle(styleId: StyleId, flyCamera = false, mode: TransitionMode = 'orbital'): void {
    const styleChanged = this.activeStyle !== styleId
    if (!styleChanged && !flyCamera) return

    this.activeStyle = styleId
    const def = STYLES[styleId]
    this.bgColorTarget.set(def.background)

    if (styleId === 'chimera') {
      this.chimeraSeed = 'CANONICAL'
      this.chimeraMixLabel = 'MGM 18 · MRC 09 · PRS 13'
    }

    if (styleChanged) {
      const duration = BASE_MODE_DURATIONS[mode]
      this.launchTransition(styleId, mode, duration, 1.0, false, (p) =>
        styleId === 'chimera' ? this.getCanonicalChimeraArchetype(p.spec.tier) : styleId,
      )
    }

    if (flyCamera) {
      this.flyToCameraPreset(def.cameraPreset)
    }

    this.emitStats()
  }

  public flyToCameraPreset(preset: CameraPreset, duration = 1.75): void {
    const startTarget = this.controls.target.clone()
    const endTarget = new THREE.Vector3(...preset.target)

    const startOffset = this.camera.position.clone().sub(startTarget)
    const endOffset = new THREE.Vector3(...preset.position).sub(endTarget)

    const startSpherical = new THREE.Spherical().setFromVector3(startOffset)
    const endSpherical = new THREE.Spherical().setFromVector3(endOffset)

    // Shortest signed azimuth arc around Y so camera never whips 300+ deg
    let deltaTheta = endSpherical.theta - startSpherical.theta
    while (deltaTheta > Math.PI) deltaTheta -= Math.PI * 2
    while (deltaTheta < -Math.PI) deltaTheta += Math.PI * 2

    this.cameraFlight = {
      elapsed: 0,
      duration,
      startSpherical,
      endSpherical,
      deltaTheta,
      startTarget,
      endTarget,
    }
  }

  public shuffleChimera(mode: TransitionMode = 'orbital'): void {
    this.activeStyle = 'chimera'
    const def = STYLES.chimera
    this.bgColorTarget.set(def.background)

    const deck: MaterialArchetype[] = []
    for (const arch of ALL_ARCHETYPES) {
      for (let k = 0; k < 5; k++) {
        deck.push(arch)
      }
    }
    while (deck.length < this.petals.length) {
      deck.push(ALL_ARCHETYPES[Math.floor(Math.random() * ALL_ARCHETYPES.length)])
    }
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const tmp = deck[i]
      deck[i] = deck[j]
      deck[j] = tmp
    }

    const counts: Record<MaterialArchetype, number> = {
      celadon: 0,
      mercury: 0,
      telemetry: 0,
      prism: 0,
      magma: 0,
    }
    for (const arch of deck) {
      counts[arch]++
    }

    const duration = SHUFFLE_MODE_DURATIONS[mode]
    const radiusScale = mode === 'orbital' ? 0.65 : mode === 'constellation' ? 0.82 : 0.78

    this.launchTransition('chimera', mode, duration, radiusScale, true, (_p, idx) => deck[idx])

    const seedHex = Math.floor(0x1000 + Math.random() * 0xefff)
      .toString(16)
      .toUpperCase()
    this.chimeraSeed = `SEED #${seedHex}`
    this.chimeraMixLabel = ALL_ARCHETYPES.map(
      (a) => `${ARCHETYPE_LABELS[a]} ${String(counts[a]).padStart(2, '0')}`,
    ).join(' · ')

    this.emitStats()
  }

  public setBloom(normalizedBloom: number): void {
    this.bloomTarget = THREE.MathUtils.clamp(normalizedBloom, 0, 1)
  }

  public setAutoRotate(enabled: boolean): void {
    this.controls.autoRotate = enabled
  }

  /**
   * Synchronously renders a fresh frame and captures a crisp UI-free PNG data URL.
   */
  public captureSnapshotDataUrl(): string {
    this.composer.render()
    return this.renderer.domElement.toDataURL('image/png')
  }

  private emitStats(): void {
    if (!this.callbacks.onStatsChange) return
    this.callbacks.onStatsChange({
      vertices: this.totalVertices,
      petals: this.petals.length,
      activeParticles: this.particles.getActiveCount(this.activeStyle, this.surfaceCloudCount),
      chimeraSeed: this.chimeraSeed,
      chimeraMixLabel: this.chimeraMixLabel,
    })
  }

  private readonly handleControlsStart = (): void => {
    // Immediately yield full control to OrbitControls (zero camera tug-of-war even mid-morph!)
    this.cameraFlight = null
    this.callbacks.onUserCameraStart?.()
  }

  private readonly handleControlsEnd = (): void => {
    this.callbacks.onUserCameraEnd?.()
  }

  private readonly handlePointerMove = (e: PointerEvent): void => {
    this.pointerTargetX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1
    this.pointerTargetY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1
  }

  private readonly handleResize = (): void => {
    if (this.disposed) return
    const width = Math.max(1, this.container.clientWidth || window.innerWidth)
    const height = Math.max(1, this.container.clientHeight || window.innerHeight)
    const pixelRatio = this.isSoftwareRenderer ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)

    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()

    this.renderer.setPixelRatio(pixelRatio)
    this.renderer.setSize(width, height, false)

    this.composer.setPixelRatio(pixelRatio)
    this.composer.setSize(width, height)
    this.bloomPass.resolution.set(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5)))
    this.materials.uniforms.uPixelRatio.value = pixelRatio
    this.cosmicBackdrop.setPixelRatio(pixelRatio)
    this.particles.setPixelRatio(pixelRatio)
    this.shockwave.setPixelRatio(pixelRatio)
  }

  private readonly loop = (now: number): void => {
    if (this.disposed) return

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000))
    this.lastTime = now
    this.elapsed += dt

    this.updateScene(dt)
    this.controls.update()
    // Update sky dome & camera-aligned backlight halo right after controls.update() for zero orbit lag
    this.cosmicBackdrop.update(dt, this.elapsed, this.activeStyle, this.camera, this.controls.target)
    this.composer.render()

    if (this.disposed) return

    if (this.isSoftwareRenderer) {
      this.paceTimerId = window.setTimeout(() => {
        if (!this.disposed) {
          this.lastTime = performance.now() - 40
          this.rafId = requestAnimationFrame(this.loop)
        }
      }, 90)
    } else {
      this.rafId = requestAnimationFrame(this.loop)
    }
  }

  private updateScene(dt: number): void {
    const def = STYLES[this.activeStyle]
    const bd = BACKDROP_CONFIGS[this.activeStyle]
    const lerpSlow = 1 - Math.exp(-dt * 3.6)
    const lerpMed = 1 - Math.exp(-dt * 5.4)
    const lerpFast = 1 - Math.exp(-dt * 11.5)
    const lerpBloom = 1 - Math.exp(-dt * 7.2)
    const cleanupStep = dt / 0.18 // Guaranteed <=0.18s smooth fade on cross-mode interruption

    const u = this.materials.uniforms
    u.uTime.value = this.elapsed

    // Advance unified transition clock
    if (this.morphActive) {
      this.morphElapsed += dt
    } else if (this.morphElapsed < 10) {
      this.morphElapsed = Math.min(10, this.morphElapsed + dt)
    }

    const mode = this.activeMorphMode
    const t = this.morphElapsed
    const timeScale = this.morphDuration / BASE_MODE_DURATIONS[mode]
    const morphNorm = this.morphActive ? THREE.MathUtils.clamp(t / this.morphDuration, 0, 1) : 1

    // 0. Deferred scene.environment swap right at each mode's visual climax
    if (this.pendingEnvStyle !== null) {
      this.envSwapDelay -= dt
      if (this.envSwapDelay <= 0) {
        this.applyEnvForStyle(this.pendingEnvStyle)
        this.pendingEnvStyle = null
      }
    }

    // 1. Cinematic Showcase spherical camera flight + Mode-specific Dolly-Zoom FOV breathing
    if (this.cameraFlight) {
      this.cameraFlight.elapsed += dt
      const rawT = Math.min(1, this.cameraFlight.elapsed / this.cameraFlight.duration)
      const e = easeInOutCubic(rawT)

      const s0 = this.cameraFlight.startSpherical
      const s1 = this.cameraFlight.endSpherical
      this.tmpSpherical.set(
        THREE.MathUtils.lerp(s0.radius, s1.radius, e),
        THREE.MathUtils.lerp(s0.phi, s1.phi, e),
        s0.theta + this.cameraFlight.deltaTheta * e,
      )
      this.controls.target.lerpVectors(this.cameraFlight.startTarget, this.cameraFlight.endTarget, e)
      this.tmpVec.setFromSpherical(this.tmpSpherical)
      this.camera.position.copy(this.controls.target).add(this.tmpVec)

      if (rawT >= 1) {
        this.cameraFlight = null
      }
    }

    const fovAmp = this.morphIsShuffle ? 0.65 : 1.0
    const targetFov = this.morphActive ? evaluateModeFov(mode, morphNorm, fovAmp) : BASE_FOV
    if (Math.abs(this.camera.fov - targetFov) > 0.005) {
      this.camera.fov += (targetFov - this.camera.fov) * lerpFast
      if (Math.abs(this.camera.fov - targetFov) <= 0.005) {
        this.camera.fov = targetFov
      }
      this.camera.updateProjectionMatrix()
    }

    // 2. Background, fog, HDR exposure, dark-mode Bloom Swell (+0.46), Chromatic (0.0068), Exposure Surge (+0.22) & Anamorphic Flare (0.38)
    this.bgColorCurrent.lerp(this.bgColorTarget, lerpSlow)
    this.fog.color.copy(this.bgColorCurrent)
    this.fog.density += (def.fogDensity - this.fog.density) * lerpSlow

    this.renderer.toneMappingExposure += (def.exposure - this.renderer.toneMappingExposure) * lerpSlow
    this.bloomPass.threshold += (def.bloomThreshold - this.bloomPass.threshold) * lerpSlow
    this.bloomPass.radius += (def.bloomRadius - this.bloomPass.radius) * lerpSlow

    // Compute per-mode climax envelope (~0.45s bright burst centered on swap peak)
    let climaxEnv = 0
    let swellEnv = 0
    let climaxMul = 1.0
    if (this.morphActive) {
      let cStart = 0.34 * timeScale
      let cEnd = 0.8 * timeScale
      if (mode === 'phase_burn') {
        cStart = 0.28 * timeScale
        cEnd = 0.78 * timeScale
      } else if (mode === 'laser_print') {
        cStart = 0.56 * timeScale
        cEnd = 1.02 * timeScale
      } else if (mode === 'counter_vortex') {
        cStart = 0.44 * timeScale
        cEnd = 0.9 * timeScale
      } else if (mode === 'singularity') {
        cStart = 0.72 * timeScale
        cEnd = 1.2 * timeScale
        climaxMul = 1.15
      } else if (mode === 'constellation') {
        cStart = 0.52 * timeScale
        cEnd = 1.08 * timeScale
        climaxMul = 0.88
      } else if (mode === 'cascade') {
        cStart = 0.66 * timeScale
        cEnd = 1.18 * timeScale
        climaxMul = 0.65
      } else if (mode === 'rift_fold') {
        cStart = 0.58 * timeScale
        cEnd = 1.02 * timeScale
        climaxMul = 1.14
      }
      if (t > cStart && t < cEnd) {
        climaxEnv = Math.pow(Math.sin(((t - cStart) / (cEnd - cStart)) * Math.PI), 1.3) * climaxMul
      }

      const swStart = 0.14 * timeScale
      const swEnd = this.morphDuration * 0.82
      if (t > swStart && t < swEnd) {
        swellEnv = Math.sin(((t - swStart) / (swEnd - swStart)) * Math.PI)
      }
    }

    const bloomSwell = def.isLight ? 0.0 : swellEnv * (this.morphIsShuffle ? 0.28 : 0.46)
    const targetBloomStrength = def.bloomStrength + bloomSwell
    this.bloomPass.strength += (targetBloomStrength - this.bloomPass.strength) * lerpMed

    const targetChromatic = Math.min(0.0076, climaxEnv * (this.morphIsShuffle ? 0.0044 : 0.0068))
    this.chromaticCurrent += (targetChromatic - this.chromaticCurrent) * lerpFast
    if (targetChromatic === 0 && this.chromaticCurrent < 0.00004) this.chromaticCurrent = 0

    // Exposure Surge & Anamorphic Horizontal Streak: strictly 0.0 in light 01 CELADON mode!
    const targetExposureSurge = def.isLight
      ? 0.0
      : Math.min(0.25, climaxEnv * (this.morphIsShuffle ? 0.13 : 0.22))
    this.exposureSurgeCurrent += (targetExposureSurge - this.exposureSurgeCurrent) * lerpFast
    if (targetExposureSurge === 0 && this.exposureSurgeCurrent < 0.0004) this.exposureSurgeCurrent = 0

    const targetFlare = def.isLight ? 0.0 : Math.min(0.44, climaxEnv * (this.morphIsShuffle ? 0.24 : 0.38))
    this.flareStrengthCurrent += (targetFlare - this.flareStrengthCurrent) * lerpFast
    if (targetFlare === 0 && this.flareStrengthCurrent < 0.0015) this.flareStrengthCurrent = 0

    this.cinematicPass.uniforms['uChromatic'].value = this.chromaticCurrent
    this.cinematicPass.uniforms['uExposureSurge'].value = this.exposureSurgeCurrent
    this.cinematicPass.uniforms['uFlareStrength'].value = this.flareStrengthCurrent

    // 3. Mode-specific global shader & 3D FX suite drivers (+ <=0.18s interruption cleanup)
    let laserApexFlash = 0
    let laserPrintRain = 0
    let singCharge = 0
    let singBurst = 0
    let constOrbit = 0

    if (this.morphActive && mode === 'phase_burn') {
      const inEnv = THREE.MathUtils.clamp((t - 0.08 * timeScale) / (0.12 * timeScale), 0, 1)
      const outEnv = 1.0 - THREE.MathUtils.clamp((t - 1.12 * timeScale) / (0.36 * timeScale), 0, 1)
      this.phaseActiveLive = inEnv * outEnv
      const rU = THREE.MathUtils.clamp((t - 0.12 * timeScale) / (1.1 * timeScale), 0, 1)
      this.phaseRadiusLive = easeInOutQuad(rU) * 4.3
    } else if (this.phaseActiveLive > 0) {
      this.phaseActiveLive = Math.max(0, this.phaseActiveLive - cleanupStep)
      this.phaseRadiusLive += dt * 2.4
    }
    u.uPhaseActive.value = this.phaseActiveLive
    u.uPhaseRadius.value = this.phaseRadiusLive
    this.shockwave.setPhaseState(this.phaseActiveLive, this.phaseRadiusLive)

    if (this.morphActive && mode === 'laser_print') {
      const fadeIn = THREE.MathUtils.clamp(t / (0.08 * timeScale), 0, 1)
      const fadeOut = 1.0 - THREE.MathUtils.clamp((t - 1.46 * timeScale) / (0.14 * timeScale), 0, 1)
      this.scanActiveLive = fadeIn * fadeOut

      if (t < 0.64 * timeScale) {
        const upT = t / (0.64 * timeScale)
        this.scanYLive = THREE.MathUtils.lerp(-1.6, 2.4, upT)
        this.laserHoloBoostLive = Math.min(1.0, this.laserHoloBoostLive + dt * 3.4)
      } else if (t < 0.8 * timeScale) {
        this.scanYLive = 2.4
        const apexU = (t - 0.64 * timeScale) / (0.16 * timeScale)
        laserApexFlash = Math.sin(apexU * Math.PI)
        this.laserHoloBoostLive = 1.0
      } else {
        const dnT = THREE.MathUtils.clamp((t - 0.8 * timeScale) / (0.75 * timeScale), 0, 1)
        this.scanYLive = THREE.MathUtils.lerp(2.4, -1.6, dnT)
        laserPrintRain = Math.sin(Math.min(1, dnT) * Math.PI)
        this.laserHoloBoostLive = 1.0 - easeInOutCubic(dnT)
      }
    } else {
      if (this.scanActiveLive > 0) {
        this.scanActiveLive = Math.max(0, this.scanActiveLive - cleanupStep)
      }
      if (this.laserHoloBoostLive > 0) {
        this.laserHoloBoostLive = Math.max(0, this.laserHoloBoostLive - cleanupStep)
      }
    }
    u.uScanActive.value = this.scanActiveLive
    u.uScanY.value = this.scanYLive
    this.shockwave.setLaserState(this.scanActiveLive, this.scanYLive, laserApexFlash, laserPrintRain)

    if (this.morphActive && mode === 'singularity') {
      if (t > 0.52 * timeScale && t < 0.8 * timeScale) {
        singCharge = Math.sin(THREE.MathUtils.clamp((t - 0.52 * timeScale) / (0.28 * timeScale), 0, 1) * Math.PI)
      }
      if (t >= 0.78 * timeScale) {
        singBurst = THREE.MathUtils.clamp((t - 0.78 * timeScale) / (0.86 * timeScale), 0, 1)
      }
      this.shockwave.setSingularityState(morphNorm, singCharge, singBurst)
    }

    if (this.morphActive && mode === 'constellation') {
      const constGrow = easeInOutCubic(THREE.MathUtils.clamp(t / (0.48 * timeScale), 0, 1))
      if (t >= 0.52 * timeScale && t < 1.08 * timeScale) {
        constOrbit = easeInOutCubic((t - 0.52 * timeScale) / (0.56 * timeScale)) * 0.42
      } else if (t >= 1.08 * timeScale) {
        constOrbit = 0.42
      }
      const sweepU = THREE.MathUtils.clamp((t - 0.52 * timeScale) / (0.55 * timeScale), 0, 1)
      const sweepLon = sweepU * TWO_PI
      const sweepActive =
        t >= 0.5 * timeScale && t <= 1.12 * timeScale
          ? Math.sin(THREE.MathUtils.clamp((t - 0.5 * timeScale) / (0.62 * timeScale), 0, 1) * Math.PI)
          : 0
      const dissolve = THREE.MathUtils.clamp((t - 1.06 * timeScale) / (0.56 * timeScale), 0, 1)
      this.shockwave.setConstellationState(
        this.flowerHead.rotation.y + constOrbit,
        constGrow,
        sweepLon,
        sweepActive,
        dissolve,
      )
    }

    if (this.morphActive && mode === 'cascade') {
      const mistSurge =
        t > 0.5 * timeScale && t < 1.66 * timeScale
          ? Math.sin(THREE.MathUtils.clamp((t - 0.5 * timeScale) / (1.16 * timeScale), 0, 1) * Math.PI)
          : 0
      const risePhase = THREE.MathUtils.clamp((t - 0.68 * timeScale) / (1.02 * timeScale), 0, 1)
      this.shockwave.setCascadeState(morphNorm, mistSurge, risePhase)
    }

    if (this.morphActive && mode === 'rift_fold') {
      let riftOpen = 0
      if (t < 0.46 * timeScale) {
        riftOpen = easeInOutCubic(t / (0.46 * timeScale))
      } else if (t < 1.06 * timeScale) {
        riftOpen = 1.0
      } else {
        riftOpen = 1.0 - easeInOutCubic(THREE.MathUtils.clamp((t - 1.06 * timeScale) / (0.18 * timeScale), 0, 1))
      }
      const riftClimax =
        t > 0.56 * timeScale && t < 0.96 * timeScale
          ? Math.sin(THREE.MathUtils.clamp((t - 0.56 * timeScale) / (0.4 * timeScale), 0, 1) * Math.PI)
          : 0
      const riftClose = THREE.MathUtils.clamp((t - 1.06 * timeScale) / (0.54 * timeScale), 0, 1)
      this.shockwave.setRiftState(this.flowerHead.rotation.y, riftOpen, riftClimax, riftClose)
    }

    // 4. Smooth lighting rig interpolation + mode-aligned heart energy charge
    const L = def.lights
    this.ambientLight.color.lerp(this.tmpColor.set(L.ambientColor), lerpSlow)
    this.ambientLight.intensity += (L.ambientIntensity - this.ambientLight.intensity) * lerpSlow

    this.hemiLight.color.lerp(this.tmpColor.set(L.hemiSkyColor), lerpSlow)
    this.hemiLight.groundColor.lerp(this.tmpColor.set(L.hemiGroundColor), lerpSlow)
    this.hemiLight.intensity += (L.hemiIntensity - this.hemiLight.intensity) * lerpSlow

    this.keyLight.color.lerp(this.tmpColor.set(L.keyColor), lerpSlow)
    this.keyLight.intensity += (L.keyIntensity - this.keyLight.intensity) * lerpSlow
    this.keyLight.position.lerp(this.tmpVec.set(...L.keyPos), lerpSlow)

    this.rimCyanLight.color.lerp(this.tmpColor.set(L.rimCyanColor), lerpSlow)
    this.rimCyanLight.intensity += (L.rimCyanIntensity - this.rimCyanLight.intensity) * lerpSlow
    this.rimCyanLight.position.lerp(this.tmpVec.set(...L.rimCyanPos), lerpSlow)

    this.rimVioletLight.color.lerp(this.tmpColor.set(L.rimVioletColor), lerpSlow)
    this.rimVioletLight.intensity += (L.rimVioletIntensity - this.rimVioletLight.intensity) * lerpSlow
    this.rimVioletLight.position.lerp(this.tmpVec.set(...L.rimVioletPos), lerpSlow)

    this.rimGoldLight.color.lerp(this.tmpColor.set(L.rimGoldColor), lerpSlow)
    this.rimGoldLight.intensity += (L.rimGoldIntensity - this.rimGoldLight.intensity) * lerpSlow
    this.rimGoldLight.position.lerp(this.tmpVec.set(...L.rimGoldPos), lerpSlow)

    let heartCharge = 0
    if (this.morphActive) {
      if (mode === 'orbital') {
        const s0Dur = 0.28 * timeScale
        if (t < s0Dur) {
          heartCharge = Math.sin((t / s0Dur) * Math.PI) * 1.75
        } else {
          const gStart = 0.9 * timeScale
          const gDur = 0.36 * timeScale
          if (t > gStart && t < gStart + gDur) {
            heartCharge = Math.sin(((t - gStart) / gDur) * Math.PI) * 1.4
          }
        }
      } else if (mode === 'phase_burn') {
        if (t < 0.42 * timeScale) {
          heartCharge = Math.sin((t / (0.42 * timeScale)) * Math.PI) * 2.4
        }
      } else if (mode === 'laser_print') {
        heartCharge = laserApexFlash * 1.6
      } else if (mode === 'counter_vortex') {
        heartCharge = climaxEnv * 1.5
      } else if (mode === 'singularity') {
        heartCharge = singCharge * 2.8 + Math.sin(Math.min(1, singBurst * 2.4) * Math.PI) * 2.2
      } else if (mode === 'constellation') {
        heartCharge = climaxEnv * 1.35
      } else if (mode === 'cascade') {
        heartCharge = climaxEnv * 1.25
      } else if (mode === 'rift_fold') {
        heartCharge = climaxEnv * 2.1
      }
      if (def.isLight) heartCharge *= 0.28
    }

    const openDamp = 1.0 - this.bloomCurrent * 0.2
    const heartPulse = Math.sin(this.elapsed * 2.15) * 0.65 + Math.sin(this.elapsed * 4.7) * 0.35
    const targetHeartInt = Math.max(
      0,
      (L.heartIntensity + heartPulse * L.heartPulseAmp) * openDamp + heartCharge,
    )
    this.heartLight.color.lerp(this.tmpColor.set(L.heartColor), lerpSlow)
    this.heartLight.intensity += (targetHeartInt - this.heartLight.intensity) * lerpFast

    // 5. Cursor-following specular fill light + deep-space camera-aligned backlight rim
    this.pointerX += (this.pointerTargetX - this.pointerX) * lerpMed
    this.pointerY += (this.pointerTargetY - this.pointerY) * lerpMed

    this.camera.getWorldDirection(this.camFwd)
    this.camRight.crossVectors(this.camFwd, this.camera.up).normalize()
    this.camUp.crossVectors(this.camRight, this.camFwd).normalize()

    this.tmpVec2
      .copy(this.controls.target)
      .addScaledVector(this.camFwd, -3.15)
      .addScaledVector(this.camRight, this.pointerX * 3.4)
      .addScaledVector(this.camUp, -this.pointerY * 2.5)
    this.cursorLight.position.lerp(this.tmpVec2, lerpMed)
    this.cursorLight.color.lerp(this.tmpColor.set(def.cursorLightHex), lerpSlow)
    this.cursorLight.intensity += (def.cursorLightIntensity - this.cursorLight.intensity) * lerpSlow

    this.tmpVec2
      .copy(this.controls.target)
      .addScaledVector(this.camFwd, 6.5)
    this.tmpVec2.y += 2.2
    this.backRimLight.position.lerp(this.tmpVec2, lerpMed)
    this.backRimLight.color.lerp(this.tmpColor.set(bd.backRimColor), lerpSlow)
    this.backRimLight.intensity += (bd.backRimIntensity - this.backRimLight.intensity) * lerpSlow

    // 6. Shader overlay weights (including laser_print temporary holographic skeleton boost)
    const targetWire = Math.max(def.wireframeOpacity, this.laserHoloBoostLive * (def.isLight ? 0.34 : 0.56))
    const targetCloud = Math.max(def.pointCloudOpacity, this.laserHoloBoostLive * (def.isLight ? 0.52 : 0.92))
    const overlayLerp = this.laserHoloBoostLive > 0.01 ? lerpFast : lerpSlow
    u.uWireframeOpacity.value += (targetWire - u.uWireframeOpacity.value) * overlayLerp
    u.uPointCloudOpacity.value += (targetCloud - u.uPointCloudOpacity.value) * overlayLerp
    u.uPolarRingOpacity.value += (def.polarRingsOpacity - u.uPolarRingOpacity.value) * lerpSlow
    u.uMercuryWaveAmp.value += (def.mercuryWaveAmp - u.uMercuryWaveAmp.value) * lerpSlow

    const ringOp = u.uPolarRingOpacity.value
    this.polarRingsGroup.visible = ringOp > 0.008
    if (this.polarRingsGroup.visible) {
      this.materials.polarRingOuter.opacity = ringOp * 0.44
      this.materials.polarRingInner.opacity = ringOp * 0.3
      this.polarRingOuter.rotation.y = this.elapsed * 0.14
      this.polarRingInner.rotation.y = -this.elapsed * 0.22
    }

    // 7. Anatomy material smooth lerp
    const theme = ANATOMY_THEMES[this.activeStyle]
    this.materials.stem.color.lerp(theme.stemColor, lerpSlow)
    this.materials.stem.roughness += (theme.roughness - this.materials.stem.roughness) * lerpSlow
    this.materials.stem.metalness += (theme.metalness - this.materials.stem.metalness) * lerpSlow
    this.materials.stem.clearcoat += (theme.clearcoat - this.materials.stem.clearcoat) * lerpSlow
    this.materials.stem.envMapIntensity +=
      (theme.envMapIntensity - this.materials.stem.envMapIntensity) * lerpSlow
    this.materials.stem.bumpScale += (theme.bumpScale - this.materials.stem.bumpScale) * lerpSlow
    this.materials.stem.emissive.lerp(theme.stemEmissive, lerpSlow)
    this.materials.stem.emissiveIntensity +=
      (theme.stemEmissiveIntensity - this.materials.stem.emissiveIntensity) * lerpSlow

    this.materials.calyx.color.lerp(theme.calyxColor, lerpSlow)
    this.materials.calyx.roughness += (theme.roughness - this.materials.calyx.roughness) * lerpSlow
    this.materials.calyx.metalness += (theme.metalness - this.materials.calyx.metalness) * lerpSlow
    this.materials.calyx.clearcoat += (theme.clearcoat - this.materials.calyx.clearcoat) * lerpSlow
    this.materials.calyx.envMapIntensity +=
      (theme.envMapIntensity - this.materials.calyx.envMapIntensity) * lerpSlow
    this.materials.calyx.bumpScale += (theme.bumpScale - this.materials.calyx.bumpScale) * lerpSlow
    this.materials.calyx.emissive.lerp(theme.calyxEmissive, lerpSlow)
    this.materials.calyx.emissiveIntensity +=
      (theme.calyxEmissiveIntensity - this.materials.calyx.emissiveIntensity) * lerpSlow

    const targetAnatomyWire = Math.max(theme.anatomyWireOpacity, this.laserHoloBoostLive * 0.28)
    this.materials.anatomyWireframe.opacity +=
      (targetAnatomyWire - this.materials.anatomyWireframe.opacity) * overlayLerp
    this.anatomyWireGroup.visible = this.materials.anatomyWireframe.opacity > 0.005

    this.materials.pistil.color.lerp(theme.pistilColor, lerpSlow)
    this.materials.pistil.emissive.lerp(theme.pistilEmissive, lerpSlow)
    this.materials.pistil.emissiveIntensity +=
      (theme.pistilEmissiveIntensity + heartCharge * 0.55 - this.materials.pistil.emissiveIntensity) *
      lerpMed
    this.materials.pistil.envMapIntensity +=
      (theme.envMapIntensity - this.materials.pistil.envMapIntensity) * lerpSlow
    this.materials.filament.color.lerp(theme.filamentColor, lerpSlow)
    this.materials.anther.color.lerp(theme.antherColor, lerpSlow)
    this.materials.anther.emissive.lerp(theme.antherEmissive, lerpSlow)
    const antherBreath = 1 + 0.12 * Math.sin(this.elapsed * 2.15)
    this.materials.anther.emissiveIntensity +=
      (theme.antherEmissiveIntensity * antherBreath +
        heartCharge * 0.65 -
        this.materials.anther.emissiveIntensity) *
      lerpMed

    // 8. Global sculpture motion & Stage 0 inward gather contraction
    if (Math.abs(this.morphSpinVel) > 0.001) {
      this.flowerHead.rotation.y += this.morphSpinVel * dt
      this.morphSpinVel *= Math.exp(-dt * 2.4)
    } else {
      this.morphSpinVel = 0
    }

    let gatherBloomOffset = 0
    if (this.morphActive) {
      if (mode === 'orbital') {
        const gDur = 0.28 * timeScale
        if (t < gDur) {
          gatherBloomOffset = -0.26 * Math.sin((t / gDur) * Math.PI) * (this.morphIsShuffle ? 0.78 : 1.0)
        }
      } else if (mode === 'phase_burn') {
        const gDur = 0.24 * timeScale
        if (t < gDur) {
          gatherBloomOffset = -0.18 * Math.sin((t / gDur) * Math.PI)
        }
      } else if (mode === 'singularity') {
        const gDur = 0.62 * timeScale
        if (t < gDur) {
          gatherBloomOffset = -0.42 * easeInOutCubic(t / gDur)
        }
      }
    }

    this.flowerRig.position.y = 0.36 + Math.sin(this.elapsed * 0.85) * 0.06
    this.flowerRig.rotation.z = -this.pointerX * 0.075 + Math.sin(this.elapsed * 0.52) * 0.02
    this.flowerRig.rotation.x = this.pointerY * 0.055 + Math.cos(this.elapsed * 0.44) * 0.016

    this.stamenGroup.rotation.z = -this.pointerX * 0.05 + Math.sin(this.elapsed * 1.35) * 0.016
    this.stamenGroup.rotation.x = this.pointerY * 0.04 + Math.cos(this.elapsed * 1.15) * 0.014

    // 9. Per-Petal Unified 8-Mode Master Choreography Loop
    this.bloomCurrent += (this.bloomTarget - this.bloomCurrent) * lerpBloom
    const effectiveBloom = THREE.MathUtils.clamp(this.bloomCurrent + gatherBloomOffset, 0, 1.08)

    const showWire = u.uWireframeOpacity.value > 0.008
    const showPoints = u.uPointCloudOpacity.value > 0.008
    const flashArr = u.uPetalFlash.value

    let anyPetalInFlight = false
    const armillaryEchoHeights: [number, number, number] = [0.92, 0.08, -0.58]

    // Precompute rift_fold Phase B wing hinge angle once per frame
    const riftFoldStart = 0.56 * timeScale
    const riftFoldEnd = 1.06 * timeScale
    const riftFoldU =
      mode === 'rift_fold'
        ? THREE.MathUtils.clamp((t - riftFoldStart) / Math.max(0.01, riftFoldEnd - riftFoldStart), 0, 1)
        : 0
    const riftHingeAngle = easeInOutCubic(Math.pow(riftFoldU, 0.62)) * Math.PI

    for (const p of this.petals) {
      if (this.morphActive) {
        if (mode === 'orbital') {
          // ---- MODE 1: ORBITAL VORTEX (1.65s / 1.15s shuffle) ----
          if (t < p.returnEnd) anyPetalInFlight = true

          const uw = 1 - Math.pow(1 - THREE.MathUtils.clamp(t / Math.max(0.05, p.detachEnd), 0, 1), 3)
          p.scatterX = THREE.MathUtils.lerp(p.startX, 0, uw)
          p.scatterZ = THREE.MathUtils.lerp(p.startZ, 0, uw)
          p.yawOffset = THREE.MathUtils.lerp(p.startYaw, 0, uw)
          p.petalScale = THREE.MathUtils.lerp(p.startScale, 1.0, uw)

          const midR = p.startR * 0.72
          const midY = p.startY * 0.78
          const midPitch = p.startPitch * 0.7
          const midRoll = p.startRoll * 0.7

          if (t < p.detachStart) {
            const e0 = easeInOutCubic(THREE.MathUtils.clamp(t / Math.max(0.01, p.detachStart), 0, 1))
            p.scatterR = THREE.MathUtils.lerp(p.startR, midR, e0)
            p.scatterY = THREE.MathUtils.lerp(p.startY, midY, e0)
            p.scatterPitch = THREE.MathUtils.lerp(p.startPitch, midPitch, e0)
            p.scatterRoll = THREE.MathUtils.lerp(p.startRoll, midRoll, e0)
          } else if (t < p.detachEnd) {
            const u1 = (t - p.detachStart) / Math.max(0.01, p.detachEnd - p.detachStart)
            const e1 = 1 - Math.pow(1 - u1, 3)
            p.scatterR = THREE.MathUtils.lerp(midR, p.targetR, e1)
            p.scatterY = THREE.MathUtils.lerp(midY, p.targetY, e1)
            p.scatterPitch = THREE.MathUtils.lerp(midPitch, p.targetPitch, e1)
            p.scatterRoll = THREE.MathUtils.lerp(midRoll, p.targetRoll, e1)
          } else if (t < p.returnStart) {
            const hoverU = (t - p.detachEnd) / Math.max(0.01, p.returnStart - p.detachEnd)
            const hoverEnv = Math.sin(hoverU * Math.PI)
            p.scatterR = p.targetR + hoverEnv * 0.08 * this.morphRadiusScale
            p.scatterY = p.targetY + Math.sin(this.elapsed * 3.2 + p.spec.index * 0.9) * 0.055 * hoverEnv
            p.scatterPitch = p.targetPitch
            p.scatterRoll = p.targetRoll
          } else if (t < p.returnEnd) {
            const u3 = (t - p.returnStart) / Math.max(0.01, p.returnEnd - p.returnStart)
            const snap = easeGravitySnap(u3)
            p.scatterR = Math.max(-p.spec.radius * 0.3, p.targetR * (1 - snap))
            p.scatterY = p.targetY * (1 - easeInOutCubic(u3))
            p.scatterPitch = p.targetPitch * (1 - easeInOutCubic(u3))
            p.scatterRoll = p.targetRoll * (1 - easeInOutCubic(u3))
            if (!p.landTriggered && u3 >= 0.76) {
              p.landTriggered = true
              p.landImpulse = 1.0
            }
          } else {
            p.scatterR = 0
            p.scatterY = 0
            p.scatterPitch = 0
            p.scatterRoll = 0
            if (!p.landTriggered) {
              p.landTriggered = true
              p.landImpulse = 1.0
            }
          }

          if (t < p.detachStart) {
            p.orbitAngle = p.startOrbit
          } else if (t < p.returnEnd) {
            const uOrb = (t - p.detachStart) / Math.max(0.01, p.returnEnd - p.detachStart)
            const eOrb = uOrb * uOrb * (3 - 2 * uOrb)
            p.orbitAngle = THREE.MathUtils.lerp(p.startOrbit, p.endOrbit, eOrb + 0.135 * Math.sin(TWO_PI * eOrb))
          } else {
            p.orbitAngle = 0
          }

          if (t < p.flipStart) {
            p.flipAngle =
              p.startFlip > 0.001
                ? THREE.MathUtils.lerp(p.startFlip, TWO_PI, easeInOutCubic(THREE.MathUtils.clamp(t / Math.max(0.01, p.flipStart), 0, 1)))
                : 0
          } else if (t < p.flipEnd) {
            const uFlip = (t - p.flipStart) / Math.max(0.01, p.flipEnd - p.flipStart)
            p.flipAngle = easeInOutCubic(uFlip) * TWO_PI
            if (p.pendingArchetype !== null && uFlip >= 0.5) {
              p.currentArchetype = p.pendingArchetype
              p.pendingArchetype = null
              p.mesh.material = this.materials.petals[p.currentArchetype]
              p.morphWave = 1.0
              p.swapFlash = 1.0
            }
          } else {
            if (p.pendingArchetype !== null) {
              p.currentArchetype = p.pendingArchetype
              p.pendingArchetype = null
              p.mesh.material = this.materials.petals[p.currentArchetype]
              p.morphWave = 1.0
              p.swapFlash = 1.0
            }
            p.flipAngle = 0
          }
        } else if (mode === 'phase_burn') {
          // ---- MODE 2: PHASE EROSION (1.50s · Enhanced +45% wave surge & radial breathing) ----
          if (t < this.morphDuration) anyPetalInFlight = true

          const uw = 1 - Math.pow(1 - THREE.MathUtils.clamp(t / (0.28 * timeScale), 0, 1), 3)
          p.scatterX = THREE.MathUtils.lerp(p.startX, 0, uw)
          p.scatterZ = THREE.MathUtils.lerp(p.startZ, 0, uw)
          p.yawOffset = THREE.MathUtils.lerp(p.startYaw, 0, uw)
          p.petalScale = THREE.MathUtils.lerp(p.startScale, 1.0, uw)
          p.orbitAngle = uw < 1 ? THREE.MathUtils.lerp(p.startOrbit, p.endOrbit, uw) : 0
          p.flipAngle =
            p.startFlip > 0.001 && uw < 1 ? THREE.MathUtils.lerp(p.startFlip, TWO_PI, uw) : 0
          p.scatterRoll = THREE.MathUtils.lerp(p.startRoll, 0, uw)

          // Dynamic living wave-front surge & radial breathing expansion right as phase shell crosses petal!
          const dFront = this.phaseRadiusLive - p.petalDist
          const waveCrest = Math.exp(-dFront * dFront * 2.8) * this.phaseActiveLive
          const surgeR = waveCrest * (0.26 + p.spec.tierNorm * 0.16)
          const surgeY = waveCrest * (0.14 + (1 - p.spec.tierNorm) * 0.08)
          const surgePitch = waveCrest * (0.22 + p.spec.tierNorm * 0.09)

          p.scatterR = THREE.MathUtils.lerp(p.startR, 0, uw) + surgeR
          p.scatterY = THREE.MathUtils.lerp(p.startY, 0, uw) + surgeY
          p.scatterPitch = THREE.MathUtils.lerp(p.startPitch, 0, uw) + surgePitch

          if (p.pendingArchetype !== null && (this.phaseRadiusLive >= p.petalDist || t >= 1.24 * timeScale)) {
            p.currentArchetype = p.pendingArchetype
            p.pendingArchetype = null
            p.mesh.material = this.materials.petals[p.currentArchetype]
            p.morphWave = 1.0
            p.swapFlash = 1.0
            p.landImpulse = 1.0
          }
        } else if (mode === 'laser_print') {
          // ---- MODE 3: LIDAR LASER PRINT (1.60s · Enhanced tiered holographic levitation +0.18..+0.52) ----
          if (t < this.morphDuration) anyPetalInFlight = true

          const uw = 1 - Math.pow(1 - THREE.MathUtils.clamp(t / (0.26 * timeScale), 0, 1), 3)
          p.scatterX = THREE.MathUtils.lerp(p.startX, 0, uw)
          p.scatterZ = THREE.MathUtils.lerp(p.startZ, 0, uw)
          p.yawOffset = THREE.MathUtils.lerp(p.startYaw, 0, uw)
          p.petalScale = THREE.MathUtils.lerp(p.startScale, 1.0, uw)
          p.orbitAngle = uw < 1 ? THREE.MathUtils.lerp(p.startOrbit, p.endOrbit, uw) : 0
          p.flipAngle =
            p.startFlip > 0.001 && uw < 1 ? THREE.MathUtils.lerp(p.startFlip, TWO_PI, uw) : 0
          p.scatterRoll = THREE.MathUtils.lerp(p.startRoll, 0, uw)

          const tierLiftY = p.laserTierLiftY // Inner +0.52 -> Outer +0.18 unmistakable 3D exploded tiers!
          const tierLiftR = THREE.MathUtils.lerp(0.06, 0.22, p.spec.tierNorm)

          if (t < 0.64 * timeScale) {
            if (!p.scanLifted && this.scanYLive >= p.petalPrintY) {
              p.scanLifted = true
              p.swapFlash = 0.52
            }
            const targetLiftY = p.scanLifted ? tierLiftY : 0
            const targetLiftR = p.scanLifted ? tierLiftR : THREE.MathUtils.lerp(p.startR, 0, uw)
            p.scatterY += (targetLiftY - p.scatterY) * lerpFast
            p.scatterR += (targetLiftR - p.scatterR) * lerpFast
            p.scatterPitch = p.scanLifted
              ? Math.sin(this.elapsed * 20.0 + p.spec.index * 1.4) * 0.045 - 0.06
              : THREE.MathUtils.lerp(p.startPitch, 0, uw)
          } else if (t < 0.8 * timeScale) {
            p.scatterY += (tierLiftY - p.scatterY) * lerpFast
            p.scatterR += (tierLiftR - p.scatterR) * lerpFast
            p.scatterPitch = Math.sin(this.elapsed * 18.0 + p.spec.index * 1.4) * 0.035 - 0.06
          } else {
            if (p.pendingArchetype !== null && (this.scanYLive <= p.petalPrintY || t >= 1.5 * timeScale)) {
              p.currentArchetype = p.pendingArchetype
              p.pendingArchetype = null
              p.mesh.material = this.materials.petals[p.currentArchetype]
              p.morphWave = 1.0
              p.swapFlash = 1.0
              p.landImpulse = 0.95
            }
            const printed = p.pendingArchetype === null
            if (t >= 1.56 * timeScale) {
              p.scatterY = 0
              p.scatterR = 0
              p.scatterPitch = 0
            } else {
              p.scatterY += ((printed ? 0 : tierLiftY) - p.scatterY) * lerpFast
              p.scatterR += ((printed ? 0 : tierLiftR) - p.scatterR) * lerpFast
              p.scatterPitch += ((printed ? 0 : -0.06) - p.scatterPitch) * lerpFast
            }
          }
        } else if (mode === 'counter_vortex') {
          // ---- MODE 4: ARMILLARY COUNTER-VORTEX (1.55s) ----
          if (t < p.returnEnd) anyPetalInFlight = true

          const uw = 1 - Math.pow(1 - THREE.MathUtils.clamp(t / Math.max(0.05, p.detachEnd), 0, 1), 3)
          p.scatterX = THREE.MathUtils.lerp(p.startX, 0, uw)
          p.scatterZ = THREE.MathUtils.lerp(p.startZ, 0, uw)
          p.yawOffset = THREE.MathUtils.lerp(p.startYaw, 0, uw)
          p.petalScale = THREE.MathUtils.lerp(p.startScale, 1.0, uw)

          if (t < p.detachEnd) {
            const eA = 1 - Math.pow(1 - t / Math.max(0.01, p.detachEnd), 3)
            p.scatterR = THREE.MathUtils.lerp(p.startR, p.targetR, eA)
            p.scatterY = THREE.MathUtils.lerp(p.startY, p.targetY, eA)
            p.scatterPitch = THREE.MathUtils.lerp(p.startPitch, p.targetPitch, eA)
            p.scatterRoll = THREE.MathUtils.lerp(p.startRoll, p.targetRoll, eA)
          } else if (t < p.returnStart) {
            p.scatterR = p.targetR
            p.scatterY = p.targetY + Math.sin(this.elapsed * 4.5 + p.armillaryTier * 2.1) * 0.025
            p.scatterPitch = p.targetPitch
            p.scatterRoll = p.targetRoll
          } else if (t < p.returnEnd) {
            const u3 = (t - p.returnStart) / Math.max(0.01, p.returnEnd - p.returnStart)
            const snap = easeGravitySnap(u3)
            p.scatterR = Math.max(-p.spec.radius * 0.25, p.targetR * (1 - snap))
            p.scatterY = p.targetY * (1 - snap)
            p.scatterPitch = p.targetPitch * (1 - easeInOutCubic(u3))
            p.scatterRoll = p.targetRoll * (1 - easeInOutCubic(u3))

            if (!p.landTriggered && u3 >= 0.48) {
              p.landTriggered = true
              p.landImpulse = 1.0
              if (!this.armillaryEchoFired[p.armillaryTier]) {
                this.armillaryEchoFired[p.armillaryTier] = true
                this.shockwave.triggerArmillaryEcho(armillaryEchoHeights[p.armillaryTier])
              }
            }
          } else {
            p.scatterR = 0
            p.scatterY = 0
            p.scatterPitch = 0
            p.scatterRoll = 0
            if (!p.landTriggered) {
              p.landTriggered = true
              p.landImpulse = 1.0
            }
          }

          if (t < 0.86 * timeScale) {
            const spinE = easeInOutCubic(t / (0.86 * timeScale))
            p.orbitAngle = THREE.MathUtils.lerp(p.startOrbit, p.endOrbit, spinE)
          } else {
            p.orbitAngle = 0
          }

          if (t < p.flipStart) {
            p.flipAngle =
              p.startFlip > 0.001
                ? THREE.MathUtils.lerp(p.startFlip, TWO_PI, easeInOutCubic(THREE.MathUtils.clamp(t / Math.max(0.01, p.flipStart), 0, 1)))
                : 0
          } else if (t < p.flipEnd) {
            const uFlip = (t - p.flipStart) / Math.max(0.01, p.flipEnd - p.flipStart)
            p.flipAngle = easeInOutCubic(uFlip) * TWO_PI
            if (p.pendingArchetype !== null && uFlip >= 0.5) {
              p.currentArchetype = p.pendingArchetype
              p.pendingArchetype = null
              p.mesh.material = this.materials.petals[p.currentArchetype]
              p.morphWave = 1.0
              p.swapFlash = 1.0
            }
          } else {
            if (p.pendingArchetype !== null) {
              p.currentArchetype = p.pendingArchetype
              p.pendingArchetype = null
              p.mesh.material = this.materials.petals[p.currentArchetype]
              p.morphWave = 1.0
              p.swapFlash = 1.0
            }
            p.flipAngle = 0
          }
        } else if (mode === 'singularity') {
          // ---- MODE 5: SINGULARITY SUPERNOVA (1.70s) ----
          if (t < p.returnEnd) anyPetalInFlight = true

          if (t < p.detachStart) {
            p.scatterR = p.startR
            p.scatterY = p.startY
            p.scatterX = p.startX
            p.scatterZ = p.startZ
            p.orbitAngle = p.startOrbit
            p.yawOffset = p.startYaw
            p.flipAngle = p.startFlip
            p.scatterPitch = p.startPitch
            p.scatterRoll = p.startRoll
            p.petalScale = p.startScale
          } else if (t < p.detachEnd) {
            // Phase A: Gravitational spiral swallow into heart singularity (petalScale -> 0.02)
            const uIn = THREE.MathUtils.clamp((t - p.detachStart) / Math.max(0.01, p.detachEnd - p.detachStart), 0, 1)
            const eGrav = Math.pow(uIn, 1.9)
            p.scatterR = THREE.MathUtils.lerp(p.startR, p.targetR, eGrav)
            p.scatterY = THREE.MathUtils.lerp(p.startY, p.targetY, eGrav)
            p.scatterX = THREE.MathUtils.lerp(p.startX, 0, eGrav)
            p.scatterZ = THREE.MathUtils.lerp(p.startZ, 0, eGrav)
            p.orbitAngle = THREE.MathUtils.lerp(p.startOrbit, p.endOrbit, eGrav)
            p.yawOffset = THREE.MathUtils.lerp(p.startYaw, 0, eGrav)
            p.flipAngle = THREE.MathUtils.lerp(p.startFlip, 0, eGrav)
            p.scatterPitch = THREE.MathUtils.lerp(p.startPitch, p.targetPitch, eGrav)
            p.scatterRoll = THREE.MathUtils.lerp(p.startRoll, p.targetRoll, eGrav)
            p.petalScale = THREE.MathUtils.lerp(p.startScale, 0.02, Math.pow(uIn, 1.35))
          } else if (t < p.returnStart) {
            // Phase B: Compressed hidden inside singularity core — swap all 40 materials silently!
            p.scatterR = p.targetR
            p.scatterY = p.targetY
            p.scatterX = 0
            p.scatterZ = 0
            p.orbitAngle = TWO_PI * 0.75
            p.yawOffset = 0
            p.flipAngle = 0
            p.scatterPitch = p.targetPitch
            p.scatterRoll = p.targetRoll
            p.petalScale = 0.02
            if (p.pendingArchetype !== null && t >= p.flipStart) {
              p.currentArchetype = p.pendingArchetype
              p.pendingArchetype = null
              p.mesh.material = this.materials.petals[p.currentArchetype]
            }
          } else if (t < p.returnEnd) {
            // Phase C: Supernova kaleidoscope origami bloom (petalScale 0.02 -> 1.12 -> 1.0)!
            if (p.pendingArchetype !== null) {
              p.currentArchetype = p.pendingArchetype
              p.pendingArchetype = null
              p.mesh.material = this.materials.petals[p.currentArchetype]
            }
            if (!p.burstFlashed) {
              p.burstFlashed = true
              p.swapFlash = 1.0
              p.morphWave = 1.0
            }
            const uOut = THREE.MathUtils.clamp((t - p.returnStart) / Math.max(0.01, p.returnEnd - p.returnStart), 0, 1)
            const ePos = 1 - Math.pow(1 - uOut, 3.0)
            const burstArc = Math.sin(uOut * Math.PI) * (0.58 + p.spec.tierNorm * 0.42) * this.morphRadiusScale
            p.scatterR = THREE.MathUtils.lerp(p.targetR, 0, ePos) + burstArc
            p.scatterY =
              THREE.MathUtils.lerp(p.targetY, 0, ePos) +
              Math.sin(uOut * Math.PI) * (0.34 - p.spec.tierNorm * 0.22) * this.morphRadiusScale
            p.scatterX = 0
            p.scatterZ = 0
            p.orbitAngle = (1 - easeInOutCubic(uOut)) * TWO_PI * 0.75
            p.yawOffset = 0
            p.flipAngle = 0
            p.scatterPitch = THREE.MathUtils.lerp(p.targetPitch, 0, ePos) + Math.sin(uOut * Math.PI) * 0.24
            p.scatterRoll = THREE.MathUtils.lerp(p.targetRoll, 0, ePos)
            p.petalScale =
              uOut < 0.64
                ? THREE.MathUtils.lerp(0.02, 1.12, 1 - Math.pow(1 - uOut / 0.64, 3.0))
                : THREE.MathUtils.lerp(1.12, 1.0, easeInOutCubic((uOut - 0.64) / 0.36))
            if (!p.landTriggered && uOut >= 0.78) {
              p.landTriggered = true
              p.landImpulse = 0.92
            }
          } else {
            p.scatterR = 0
            p.scatterY = 0
            p.scatterX = 0
            p.scatterZ = 0
            p.orbitAngle = 0
            p.yawOffset = 0
            p.flipAngle = 0
            p.scatterPitch = 0
            p.scatterRoll = 0
            p.petalScale = 1.0
            if (!p.landTriggered) {
              p.landTriggered = true
              p.landImpulse = 0.92
            }
          }
        } else if (mode === 'constellation') {
          // ---- MODE 6: CHRONO LATTICE CONSTELLATION (1.75s) ----
          if (t < p.returnEnd) anyPetalInFlight = true

          if (t < p.detachStart) {
            p.scatterR = p.startR
            p.scatterY = p.startY
            p.scatterX = p.startX
            p.scatterZ = p.startZ
            p.orbitAngle = p.startOrbit
            p.yawOffset = p.startYaw
            p.scatterPitch = p.startPitch
            p.scatterRoll = p.startRoll
            p.petalScale = p.startScale
          } else if (t < p.detachEnd) {
            // Phase A: Crisp straight-line deployment onto the 40 Fibonacci sphere anchors
            const uA = THREE.MathUtils.clamp((t - p.detachStart) / Math.max(0.01, p.detachEnd - p.detachStart), 0, 1)
            const eA = 1 - Math.pow(1 - uA, 3.2)
            p.scatterR = THREE.MathUtils.lerp(p.startR, p.targetR, eA)
            p.scatterY = THREE.MathUtils.lerp(p.startY, p.targetY, eA)
            p.scatterX = THREE.MathUtils.lerp(p.startX, 0, eA)
            p.scatterZ = THREE.MathUtils.lerp(p.startZ, 0, eA)
            p.orbitAngle = THREE.MathUtils.lerp(p.startOrbit, p.endOrbit, eA)
            p.yawOffset = THREE.MathUtils.lerp(p.startYaw, 0, eA)
            p.scatterPitch = THREE.MathUtils.lerp(p.startPitch, p.targetPitch, eA)
            p.scatterRoll = THREE.MathUtils.lerp(p.startRoll, 0, eA)
            p.petalScale = THREE.MathUtils.lerp(p.startScale, 1.0, eA)
          } else if (t < p.returnStart) {
            // Phase B: Poised at exact Fibonacci lattice node orbiting locked with constellation cage
            p.scatterR = p.targetR
            p.scatterY = p.targetY
            p.scatterX = 0
            p.scatterZ = 0
            p.orbitAngle = constOrbit
            p.yawOffset = 0
            p.scatterPitch = p.targetPitch
            p.scatterRoll = 0
            p.petalScale = 1.0
          } else if (t < p.returnEnd) {
            // Phase C: Precision inner-to-outer straight-line magnetic return
            const u3 = THREE.MathUtils.clamp((t - p.returnStart) / Math.max(0.01, p.returnEnd - p.returnStart), 0, 1)
            const snap = easeGravitySnap(u3)
            const e3 = easeInOutCubic(u3)
            p.scatterR = p.targetR * (1 - snap)
            p.scatterY = p.targetY * (1 - snap)
            p.scatterX = 0
            p.scatterZ = 0
            p.orbitAngle = constOrbit * (1 - e3)
            p.yawOffset = 0
            p.scatterPitch = p.targetPitch * (1 - e3)
            p.scatterRoll = 0
            p.petalScale = 1.0
            if (!p.landTriggered && u3 >= 0.78) {
              p.landTriggered = true
              p.landImpulse = 0.96
            }
          } else {
            p.scatterR = 0
            p.scatterY = 0
            p.scatterX = 0
            p.scatterZ = 0
            p.orbitAngle = 0
            p.yawOffset = 0
            p.scatterPitch = 0
            p.scatterRoll = 0
            p.petalScale = 1.0
            if (!p.landTriggered) {
              p.landTriggered = true
              p.landImpulse = 0.96
            }
          }

          // Sharp 180° self-spin & material swap the exact instant meridian aurora crosses node longitude
          if (t < p.flipStart) {
            p.flipAngle =
              p.startFlip > 0.001
                ? THREE.MathUtils.lerp(p.startFlip, TWO_PI, easeInOutCubic(THREE.MathUtils.clamp(t / Math.max(0.01, p.flipStart), 0, 1)))
                : 0
          } else if (t < p.flipEnd) {
            const uFlip = (t - p.flipStart) / Math.max(0.01, p.flipEnd - p.flipStart)
            p.flipAngle = easeInOutCubic(uFlip) * Math.PI
            if (p.pendingArchetype !== null && uFlip >= 0.5) {
              p.currentArchetype = p.pendingArchetype
              p.pendingArchetype = null
              p.mesh.material = this.materials.petals[p.currentArchetype]
              p.morphWave = 1.0
              p.swapFlash = 1.0
            }
          } else if (t < p.returnStart) {
            if (p.pendingArchetype !== null) {
              p.currentArchetype = p.pendingArchetype
              p.pendingArchetype = null
              p.mesh.material = this.materials.petals[p.currentArchetype]
              p.morphWave = 1.0
              p.swapFlash = 1.0
            }
            p.flipAngle = Math.PI
          } else if (t < p.returnEnd) {
            const u3 = THREE.MathUtils.clamp((t - p.returnStart) / Math.max(0.01, p.returnEnd - p.returnStart), 0, 1)
            p.flipAngle = THREE.MathUtils.lerp(Math.PI, TWO_PI, easeInOutCubic(u3))
          } else {
            p.flipAngle = 0
          }
        } else if (mode === 'cascade') {
          // ---- MODE 7: PETAL CASCADE (1.75s · Crosswind flutter fall -> reverse waterfall rebirth) ----
          if (t < p.returnEnd) anyPetalInFlight = true

          // Precompute deterministic resting bottom attitude for exact C0 continuity between Phase A/B/C
          const dropFlutterRoll = Math.sin(Math.PI * 3.2 + p.spec.seed * 7.0) * 0.42 + p.targetRoll
          const dropFlutterPitch = p.targetPitch
          const dropFlutterYaw = Math.sin(Math.PI * 1.8 + p.spec.seed * 4.0) * 0.55

          if (t < p.detachStart) {
            p.scatterR = p.startR
            p.scatterY = p.startY
            p.scatterX = p.startX
            p.scatterZ = p.startZ
            p.orbitAngle = p.startOrbit
            p.yawOffset = p.startYaw
            p.flipAngle = p.startFlip
            p.scatterPitch = p.startPitch
            p.scatterRoll = p.startRoll
            p.petalScale = p.startScale
          } else if (t < p.detachEnd) {
            // Phase A: Aerodynamic diagonal crosswind flutter fall & dissolve into lower mist
            const uFall = THREE.MathUtils.clamp((t - p.detachStart) / Math.max(0.01, p.detachEnd - p.detachStart), 0, 1)
            const eFall = uFall * uFall * (1.5 - 0.5 * uFall)
            const swayEnv = Math.sin(uFall * Math.PI)
            const swayX = Math.sin(uFall * Math.PI * 2.5 + p.spec.seed * 6.28) * 0.46 * swayEnv
            const swayZ = Math.cos(uFall * Math.PI * 2.1 + p.spec.seed * 5.0) * 0.34 * swayEnv

            p.scatterR = THREE.MathUtils.lerp(p.startR, p.targetR, eFall)
            p.scatterX = THREE.MathUtils.lerp(p.startX, p.targetX, eFall) + swayX
            p.scatterZ = THREE.MathUtils.lerp(p.startZ, p.targetZ, eFall) + swayZ
            p.scatterY = THREE.MathUtils.lerp(p.startY, p.targetY, eFall)
            p.orbitAngle = THREE.MathUtils.lerp(p.startOrbit, p.endOrbit, eFall)
            p.flipAngle = THREE.MathUtils.lerp(p.startFlip, 0, eFall)
            p.scatterRoll =
              THREE.MathUtils.lerp(p.startRoll, dropFlutterRoll, eFall) +
              Math.sin(uFall * Math.PI * 3.4 + p.spec.seed * 7.0) * 0.65 * swayEnv
            p.scatterPitch =
              THREE.MathUtils.lerp(p.startPitch, dropFlutterPitch, eFall) +
              Math.cos(uFall * Math.PI * 2.8 + p.spec.seed * 4.0) * 0.32 * swayEnv
            p.yawOffset = THREE.MathUtils.lerp(p.startYaw, dropFlutterYaw, eFall)
            const shrinkU = THREE.MathUtils.clamp((uFall - 0.4) / 0.6, 0, 1)
            p.petalScale = THREE.MathUtils.lerp(p.startScale, 0.05, easeInOutQuad(shrinkU))
          } else if (t < p.returnStart) {
            // Phase B: Hidden in luminous lower mist — complete material metamorphosis!
            p.scatterR = p.targetR
            p.scatterX = p.targetX
            p.scatterZ = p.targetZ
            p.scatterY = p.targetY
            p.orbitAngle = 0
            p.flipAngle = 0
            p.scatterRoll = dropFlutterRoll
            p.scatterPitch = dropFlutterPitch
            p.yawOffset = dropFlutterYaw
            p.petalScale = 0.05
            if (p.pendingArchetype !== null && t >= p.flipStart) {
              p.currentArchetype = p.pendingArchetype
              p.pendingArchetype = null
              p.mesh.material = this.materials.petals[p.currentArchetype]
            }
          } else if (t < p.returnEnd) {
            // Phase C: Reverse-waterfall helical spiral ascent back into radiant blossom!
            if (p.pendingArchetype !== null) {
              p.currentArchetype = p.pendingArchetype
              p.pendingArchetype = null
              p.mesh.material = this.materials.petals[p.currentArchetype]
            }
            const uRise = THREE.MathUtils.clamp((t - p.returnStart) / Math.max(0.01, p.returnEnd - p.returnStart), 0, 1)
            if (!p.burstFlashed && uRise >= 0.16) {
              p.burstFlashed = true
              p.swapFlash = 0.92
              p.morphWave = 0.85
            }
            const eRise = easeInOutCubic(uRise)
            const helixEnv = Math.sin(uRise * Math.PI) // Strictly 0 at uRise=0 & uRise=1 for exact continuity!
            const helixAngle = p.spec.angle + (1 - eRise) * TWO_PI * 1.35
            const helixR = helixEnv * (1.15 + p.spec.tierNorm * 0.85) * this.morphRadiusScale

            p.scatterX = THREE.MathUtils.lerp(p.targetX, 0, eRise) + Math.sin(helixAngle) * helixR
            p.scatterZ = THREE.MathUtils.lerp(p.targetZ, 0, eRise) + Math.cos(helixAngle) * helixR
            p.scatterY = THREE.MathUtils.lerp(p.targetY, 0, eRise)
            p.scatterR = THREE.MathUtils.lerp(p.targetR, 0, eRise)
            p.orbitAngle = 0
            p.flipAngle = 0
            p.yawOffset = THREE.MathUtils.lerp(dropFlutterYaw, 0, eRise) + helixEnv * 0.65
            p.scatterPitch = THREE.MathUtils.lerp(dropFlutterPitch, 0, eRise) - helixEnv * 0.3
            p.scatterRoll = THREE.MathUtils.lerp(dropFlutterRoll, 0, eRise) + helixEnv * 0.42
            p.petalScale = THREE.MathUtils.lerp(0.05, 1.0, Math.min(1, Math.pow(uRise, 0.68)))
            if (!p.landTriggered && uRise >= 0.8) {
              p.landTriggered = true
              p.landImpulse = 0.82
            }
          } else {
            p.scatterR = 0
            p.scatterY = 0
            p.scatterX = 0
            p.scatterZ = 0
            p.orbitAngle = 0
            p.yawOffset = 0
            p.flipAngle = 0
            p.scatterPitch = 0
            p.scatterRoll = 0
            p.petalScale = 1.0
            if (!p.landTriggered) {
              p.landTriggered = true
              p.landImpulse = 0.82
            }
          }
        } else if (mode === 'rift_fold') {
          // ---- MODE 8: DIMENSIONAL RIFT FOLD (1.65s · Dual Wings -> 180° Mirror Portal Flip -> Snap) ----
          if (t < p.returnEnd) anyPetalInFlight = true

          if (t < p.detachEnd) {
            // Phase A: Vertical rift opens & left/right wings unfold cleanly into ±X feathered arcs
            const uA = THREE.MathUtils.clamp(t / Math.max(0.01, p.detachEnd), 0, 1)
            const eA = 1 - Math.pow(1 - uA, 3.0)
            p.scatterR = THREE.MathUtils.lerp(p.startR, p.targetR, eA)
            p.scatterX = THREE.MathUtils.lerp(p.startX, p.targetX, eA)
            p.scatterY = THREE.MathUtils.lerp(p.startY, p.targetY, eA)
            p.scatterZ = THREE.MathUtils.lerp(p.startZ, p.targetZ, eA)
            p.orbitAngle = THREE.MathUtils.lerp(p.startOrbit, p.endOrbit, eA)
            p.yawOffset = THREE.MathUtils.lerp(p.startYaw, 0, eA)
            p.flipAngle =
              p.startFlip > 0.001 ? THREE.MathUtils.lerp(p.startFlip, TWO_PI, eA) : 0
            p.scatterPitch = THREE.MathUtils.lerp(p.startPitch, p.targetPitch, eA)
            p.scatterRoll = THREE.MathUtils.lerp(p.startRoll, p.targetRoll, eA)
            p.petalScale = THREE.MathUtils.lerp(p.startScale, 1.0, eA)
          } else if (t < riftFoldStart) {
            // Poised full wing reveal right before 180° fold
            p.scatterR = p.targetR
            p.scatterX = p.targetX
            p.scatterY = p.targetY
            p.scatterZ = p.targetZ
            p.orbitAngle = 0
            p.yawOffset = 0
            p.flipAngle = 0
            p.scatterPitch = p.targetPitch
            p.scatterRoll = p.targetRoll
            p.petalScale = 1.0
          } else if (t < riftFoldEnd) {
            // Phase B: Both wings hinge 180° inward through the blazing x = 0 dimensional rift portal!
            p.scatterR = p.targetR
            p.scatterX = p.targetX * Math.cos(riftHingeAngle)
            p.scatterZ = p.targetZ + Math.abs(p.targetX) * Math.sin(riftHingeAngle) * 0.48
            p.scatterY = p.targetY
            p.orbitAngle = 0
            p.yawOffset = -p.wingSign * riftHingeAngle
            p.scatterPitch = p.targetPitch
            p.scatterRoll = p.targetRoll * Math.cos(riftHingeAngle)
            p.petalScale = 1.0

            // Page-turn wave swap radiating cleanly outward from central x=0 rift!
            if (t >= p.flipStart) {
              const uFlip = THREE.MathUtils.clamp((t - p.flipStart) / Math.max(0.01, p.flipEnd - p.flipStart), 0, 1)
              p.flipAngle = easeInOutCubic(uFlip) * Math.PI
              if (p.pendingArchetype !== null) {
                p.currentArchetype = p.pendingArchetype
                p.pendingArchetype = null
                p.mesh.material = this.materials.petals[p.currentArchetype]
                p.morphWave = 1.0
                p.swapFlash = 1.0
              }
            }
          } else if (t < p.returnStart) {
            // Staggered brief mirror hold before portal slam-shut recall
            if (p.pendingArchetype !== null) {
              p.currentArchetype = p.pendingArchetype
              p.pendingArchetype = null
              p.mesh.material = this.materials.petals[p.currentArchetype]
              p.morphWave = 1.0
              p.swapFlash = 1.0
            }
            p.scatterR = p.targetR
            p.scatterX = -p.targetX
            p.scatterZ = p.targetZ
            p.scatterY = p.targetY
            p.orbitAngle = 0
            p.yawOffset = -p.wingSign * Math.PI
            p.flipAngle = Math.PI
            p.scatterPitch = p.targetPitch
            p.scatterRoll = -p.targetRoll
            p.petalScale = 1.0
          } else if (t < p.returnEnd) {
            // Phase C: Portal snaps shut with diamond shockwave — mirrored wings lock back into crown!
            const u3 = THREE.MathUtils.clamp((t - p.returnStart) / Math.max(0.01, p.returnEnd - p.returnStart), 0, 1)
            const snap = easeGravitySnap(u3)
            const e3 = easeInOutCubic(u3)
            p.scatterR = p.targetR * (1 - snap)
            p.scatterX = -p.targetX * (1 - snap)
            p.scatterZ = p.targetZ * (1 - snap)
            p.scatterY = p.targetY * (1 - snap)
            p.orbitAngle = 0
            p.yawOffset = -p.wingSign * Math.PI * (1 - e3)
            p.flipAngle = THREE.MathUtils.lerp(Math.PI, TWO_PI, e3)
            p.scatterPitch = p.targetPitch * (1 - e3)
            p.scatterRoll = -p.targetRoll * (1 - e3)
            p.petalScale = 1.0
            if (!p.landTriggered && u3 >= 0.72) {
              p.landTriggered = true
              p.landImpulse = 1.0
            }
          } else {
            p.scatterR = 0
            p.scatterY = 0
            p.scatterX = 0
            p.scatterZ = 0
            p.orbitAngle = 0
            p.yawOffset = 0
            p.flipAngle = 0
            p.scatterPitch = 0
            p.scatterRoll = 0
            p.petalScale = 1.0
            if (!p.landTriggered) {
              p.landTriggered = true
              p.landImpulse = 1.0
            }
          }
        }
      }

      // Decay post-swap pulse, emissive rim flash & spring bloom flare
      if (p.morphWave > 0.002) {
        p.morphWave = Math.max(0, p.morphWave - dt * 2.5)
      } else {
        p.morphWave = 0
      }

      if (p.swapFlash > 0.002) {
        p.swapFlash = Math.max(0, p.swapFlash - dt * 3.1)
      } else {
        p.swapFlash = 0
      }

      if (p.landImpulse > 0.002) {
        p.landImpulse = Math.max(0, p.landImpulse - dt * 2.35)
      } else {
        p.landImpulse = 0
      }

      flashArr[p.spec.index] = Math.sin(p.swapFlash * Math.PI)

      const liveRadius = p.spec.radius + p.scatterR
      const liveAngle = p.spec.angle + p.orbitAngle
      p.pivot.position.set(
        Math.sin(liveAngle) * liveRadius + p.scatterX,
        p.spec.yOffset + p.scatterY,
        Math.cos(liveAngle) * liveRadius + p.scatterZ,
      )
      p.pivot.rotation.y = liveAngle + p.yawOffset

      const baseTilt = THREE.MathUtils.lerp(p.spec.closedTilt, p.spec.openTilt, effectiveBloom)

      const breath =
        Math.sin(this.elapsed * 0.92 - p.spec.tierNorm * 1.15 + p.spec.seed * 2.2) *
        (0.022 + p.spec.tierNorm * 0.032)

      const breezeDir = Math.sin(p.spec.angle) * this.pointerX + Math.cos(p.spec.angle) * this.pointerY
      const breeze = breezeDir * (0.018 + p.spec.tierNorm * 0.05)

      const waveSine = Math.sin(p.morphWave * Math.PI)
      const scalePulse = 1 + waveSine * 0.09
      const landS = 1 - p.landImpulse
      const landFlare =
        p.landImpulse > 0
          ? Math.sin(landS * Math.PI * 1.65) *
            Math.exp(-landS * 3.4) *
            (0.24 + p.spec.tierNorm * 0.1) *
            p.landAmp *
            this.morphRadiusScale
          : 0

      p.tiltGroup.rotation.x = baseTilt + breath + breeze + landFlare + p.scatterPitch
      p.tiltGroup.rotation.y = p.flipAngle
      p.tiltGroup.rotation.z =
        Math.sin(this.elapsed * 0.68 + p.spec.index * 0.7) * 0.016 * (0.4 + p.spec.tierNorm) +
        Math.cos(p.spec.angle) * this.pointerX * 0.022 +
        p.scatterRoll
      p.tiltGroup.scale.setScalar(Math.max(0.005, scalePulse * p.petalScale))

      p.wireMesh.visible = showWire
      p.points.visible = showPoints
    }

    if (this.morphActive && !anyPetalInFlight && t >= this.morphDuration) {
      this.morphActive = false
      // Guarantee exact zero rest settlement across all 40 petals after any transition completes
      for (const p of this.petals) {
        if (p.pendingArchetype !== null) {
          p.currentArchetype = p.pendingArchetype
          p.pendingArchetype = null
          p.mesh.material = this.materials.petals[p.currentArchetype]
        }
        p.scatterR = 0
        p.scatterY = 0
        p.scatterX = 0
        p.scatterZ = 0
        p.orbitAngle = 0
        p.yawOffset = 0
        p.flipAngle = 0
        p.scatterPitch = 0
        p.scatterRoll = 0
        p.petalScale = 1.0
      }
    }

    // 10. Update 8-Mode 3D Transition FX Suite & GPU atmospheric particle systems
    this.shockwave.update(dt)
    this.particles.update(dt, this.elapsed, this.activeStyle)
  }

  public dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.rafId)
    window.clearTimeout(this.paceTimerId)
    window.removeEventListener('resize', this.handleResize)
    window.removeEventListener('pointermove', this.handlePointerMove)
    this.controls.removeEventListener('start', this.handleControlsStart)
    this.controls.removeEventListener('end', this.handleControlsEnd)

    this.controls.dispose()
    this.cosmicBackdrop.dispose()
    this.shockwave.dispose()
    this.particles.dispose()
    this.materials.dispose()
    this.envs.dispose()
    this.textures.dispose()
    this.hdrSanitizePass.dispose()
    this.cinematicPass.dispose()

    for (const geo of this.disposableGeometries) {
      geo.dispose()
    }

    this.composer.dispose()
    this.renderer.dispose()
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement)
    }
  }
}
