export type StyleId =
  | 'celadon'
  | 'mercury'
  | 'telemetry'
  | 'prism'
  | 'magma'
  | 'chimera'

export type MaterialArchetype =
  | 'celadon'
  | 'mercury'
  | 'telemetry'
  | 'prism'
  | 'magma'

export type TransitionMode =
  | 'orbital'
  | 'phase_burn'
  | 'laser_print'
  | 'counter_vortex'
  | 'singularity'
  | 'constellation'
  | 'cascade'
  | 'rift_fold'

export type TransitionSelection = 'auto' | TransitionMode

export type TransitionFamily = 'vortex' | 'sweep' | 'spatial' | 'poetic'

export interface CameraPreset {
  position: [number, number, number]
  target: [number, number, number]
  defaultBloom?: number
}

export interface LightRigConfig {
  ambientColor: string
  ambientIntensity: number
  hemiSkyColor: string
  hemiGroundColor: string
  hemiIntensity: number
  keyColor: string
  keyIntensity: number
  keyPos: [number, number, number]
  rimCyanColor: string
  rimCyanIntensity: number
  rimCyanPos: [number, number, number]
  rimVioletColor: string
  rimVioletIntensity: number
  rimVioletPos: [number, number, number]
  rimGoldColor: string
  rimGoldIntensity: number
  rimGoldPos: [number, number, number]
  heartColor: string
  heartIntensity: number
  heartPulseAmp: number
}

export interface StyleDefinition {
  id: StyleId
  index: string
  code: string
  zhName: string
  note: string
  materialSpec: string
  background: string
  fogDensity: number
  isLight: boolean
  accentHex: string
  shockwaveHex: string
  flashHex: string
  cursorLightHex: string
  cursorLightIntensity: number
  exposure: number
  bloomThreshold: number
  bloomStrength: number
  bloomRadius: number
  wireframeOpacity: number
  pointCloudOpacity: number
  polarRingsOpacity: number
  mercuryWaveAmp: number
  cameraPreset: CameraPreset
  lights: LightRigConfig
}

export interface FloraStats {
  vertices: number
  petals: number
  activeParticles: number
  chimeraSeed: string
  chimeraMixLabel: string
}
