import type { StyleId, TransitionMode } from '../../types/flora'
import {
  createBrownNoiseBuffer,
  createCathedralImpulseBuffer,
  createChamberImpulseBuffer,
  createWarmthCurve,
  createWhiteNoiseBuffer,
  pickScaleNote,
  playCinemaSubDrop,
  playModalChime,
  playPluckedString,
  playReverseSwell,
  spawnDopplerNoise,
  STYLE_SCALES,
  type SpatialSends,
  type VoiceRouter,
} from './audioPrimitives'

interface AmbientStyleProfile {
  freqs: [number, number, number]
  padCutoff: number
  airFreq: number
  airGain: number
}

const AMBIENT_PROFILES: Record<StyleId, AmbientStyleProfile> = {
  celadon: {
    freqs: [146.83, 220.0, 329.63], // D3 / A3 / E4 open oriental pentatonic
    padCutoff: 440,
    airFreq: 900,
    airGain: 0.014,
  },
  mercury: {
    freqs: [55.0, 110.0, 164.81], // A1 / A2 / E3 cool metallic resonance
    padCutoff: 300,
    airFreq: 520,
    airGain: 0.011,
  },
  telemetry: {
    freqs: [65.41, 130.81, 196.0], // C2 / C3 / G3 Dorian analytical bed
    padCutoff: 520,
    airFreq: 1380,
    airGain: 0.013,
  },
  prism: {
    freqs: [146.83, 220.0, 369.99], // D3 / A3 / F#4 Lydian optical halo
    padCutoff: 660,
    airFreq: 1700,
    airGain: 0.014,
  },
  magma: {
    freqs: [46.25, 69.3, 92.5], // F#1 / C#2 / F#2 geothermal rumble
    padCutoff: 200,
    airFreq: 165,
    airGain: 0.019,
  },
  chimera: {
    freqs: [73.42, 146.83, 261.63], // D2 / D3 / C4 symphonic gallery bed
    padCutoff: 490,
    airFreq: 1050,
    airGain: 0.014,
  },
}

const SOUL_DELAY_BY_MODE: Record<TransitionMode, number> = {
  orbital: 0.56,
  phase_burn: 0.4,
  laser_print: 0.8,
  counter_vortex: 0.56,
  singularity: 0.78,
  constellation: 0.62,
  cascade: 0.82,
  rift_fold: 0.64,
}

const BASE_MASTER_GAIN = 0.44
const AMBIENT_BED_LEVEL = 0.052

interface AmbientBedNodes {
  oscs: [OscillatorNode, OscillatorNode, OscillatorNode]
  lfos: [OscillatorNode, OscillatorNode]
  airSource: AudioBufferSourceNode
  padFilter: BiquadFilterNode
  airFilter: BiquadFilterNode
  airGain: GainNode
  bedGain: GainNode
  duckGain: GainNode
}

interface TransitionBusGroup {
  dry: GainNode
  chamber: GainNode
  cathedral: GainNode
  delay: GainNode
  cleanupTimerId?: number
}

/**
 * Museum-Grade Cinema Soundscape Engine for 《FLORA // MORPH》 (100% Web Audio API).
 * - Dual-space reverb architecture: 0.65s tight Chamber + 3.4s vast dark Cathedral
 * - Stereo Ping-Pong Delay (0.27s L / 0.41s R, 2400Hz LP, 0.28 feedback)
 * - Analog-warm Master Chain (28Hz HPF -> 10.5kHz LPF -> tanh WaveShaper -> Compressor -> Master Gain)
 * - Per-transition sub-bus with 0.18s smooth cross-fade disconnect on rapid switching
 * - IMAX sidechain ducking on the continuous ambient bed during transition climaxes
 * - Unified Harmonic Scale Locking across all 8 3D transitions × 6 material styles (48 pairings)
 */
export class FloraSoundEngine {
  private ctx: AudioContext | null = null
  private dryBus: GainNode | null = null
  private chamberSend: GainNode | null = null
  private cathedralSend: GainNode | null = null
  private delaySend: GainNode | null = null
  private masterGain: GainNode | null = null
  private whiteNoiseBuffer: AudioBuffer | null = null
  private brownNoiseBuffer: AudioBuffer | null = null
  private ambientBed: AmbientBedNodes | null = null
  private activeTransitionBus: TransitionBusGroup | null = null
  private retiringBuses = new Set<TransitionBusGroup>()

  private enabled = false
  private volume = 0.82
  private currentStyle: StyleId = 'celadon'
  private celadonPitchToggle = false
  private lastTickTime = 0
  private lastHoverTime = 0

  private getEffectiveMasterGain(): number {
    return Math.max(0.0001, BASE_MASTER_GAIN * this.volume)
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtor) return null

      const ctx = new AudioCtor()
      this.ctx = ctx

      this.whiteNoiseBuffer = createWhiteNoiseBuffer(ctx, 2.0)
      this.brownNoiseBuffer = createBrownNoiseBuffer(ctx, 4.0)

      // Master Cinema Analog Chain: 28Hz tight HPF -> 10.5kHz silky LPF -> WaveShaper -> Compressor -> Master
      const masterHP = ctx.createBiquadFilter()
      masterHP.type = 'highpass'
      masterHP.frequency.value = 28
      masterHP.Q.value = 0.7

      const masterLP = ctx.createBiquadFilter()
      masterLP.type = 'lowpass'
      masterLP.frequency.value = 10500
      masterLP.Q.value = 0.55

      const warmShaper = ctx.createWaveShaper()
      warmShaper.curve = createWarmthCurve(1024, 1.42)
      warmShaper.oversample = '2x'

      const compressor = ctx.createDynamicsCompressor()
      compressor.threshold.value = -14
      compressor.knee.value = 16
      compressor.ratio.value = 4.0
      compressor.attack.value = 0.006
      compressor.release.value = 0.2

      const masterGain = ctx.createGain()
      masterGain.gain.value = this.enabled ? this.getEffectiveMasterGain() : 0.0001

      masterHP.connect(masterLP)
      masterLP.connect(warmShaper)
      warmShaper.connect(compressor)
      compressor.connect(masterGain)
      masterGain.connect(ctx.destination)
      this.masterGain = masterGain

      // Direct dry bus
      const dryBus = ctx.createGain()
      dryBus.gain.value = 1.0
      dryBus.connect(masterHP)
      this.dryBus = dryBus

      // Space 1: 0.65s Tight Architectural Chamber (tactile mechanics, piezo clicks, ceramics)
      const chamberSend = ctx.createGain()
      chamberSend.gain.value = 1.0
      const chamberConv = ctx.createConvolver()
      chamberConv.buffer = createChamberImpulseBuffer(ctx, 0.65)
      const chamberReturn = ctx.createGain()
      chamberReturn.gain.value = 0.62
      chamberSend.connect(chamberConv)
      chamberConv.connect(chamberReturn)
      chamberReturn.connect(masterHP)
      this.chamberSend = chamberSend

      // Space 2: 3.4s Vast Dark Cathedral Hall (supernova, harp, jade gong, aurora glass)
      const cathedralSend = ctx.createGain()
      cathedralSend.gain.value = 1.0
      const cathedralConv = ctx.createConvolver()
      cathedralConv.buffer = createCathedralImpulseBuffer(ctx, 3.4)
      const cathedralReturn = ctx.createGain()
      cathedralReturn.gain.value = 0.9
      cathedralSend.connect(cathedralConv)
      cathedralConv.connect(cathedralReturn)
      cathedralReturn.connect(masterHP)
      this.cathedralSend = cathedralSend

      // Stereo Ping-Pong Delay Send (0.27s L / 0.41s R, 2400Hz LP, 0.28 feedback)
      const delaySend = ctx.createGain()
      delaySend.gain.value = 1.0
      const delayL = ctx.createDelay(1.0)
      const delayR = ctx.createDelay(1.0)
      delayL.delayTime.value = 0.27
      delayR.delayTime.value = 0.41

      const lpL = ctx.createBiquadFilter()
      lpL.type = 'lowpass'
      lpL.frequency.value = 2400
      lpL.Q.value = 0.6

      const lpR = ctx.createBiquadFilter()
      lpR.type = 'lowpass'
      lpR.frequency.value = 2400
      lpR.Q.value = 0.6

      const fbL = ctx.createGain()
      const fbR = ctx.createGain()
      fbL.gain.value = 0.28
      fbR.gain.value = 0.28

      const panL = ctx.createStereoPanner()
      const panR = ctx.createStereoPanner()
      panL.pan.value = -0.68
      panR.pan.value = 0.68

      const delayReturn = ctx.createGain()
      delayReturn.gain.value = 0.54

      delaySend.connect(delayL)
      delayL.connect(lpL)
      lpL.connect(panL)
      panL.connect(delayReturn)

      lpL.connect(fbL)
      fbL.connect(delayR)
      delayR.connect(lpR)
      lpR.connect(panR)
      panR.connect(delayReturn)

      lpR.connect(fbR)
      fbR.connect(delayL)

      delayReturn.connect(masterHP)
      this.delaySend = delaySend

      this.initAmbientBed(ctx)
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    return this.ctx
  }

  private initAmbientBed(ctx: AudioContext): void {
    if (!this.dryBus || !this.cathedralSend || !this.brownNoiseBuffer) return

    const profile = AMBIENT_PROFILES[this.currentStyle]
    const bedGain = ctx.createGain()
    bedGain.gain.value = 0.0001

    // Dedicated sidechain ducking stage (decoupled from enable/disable envelope)
    const duckGain = ctx.createGain()
    duckGain.gain.value = 1.0

    const padFilter = ctx.createBiquadFilter()
    padFilter.type = 'lowpass'
    padFilter.frequency.value = profile.padCutoff
    padFilter.Q.value = 0.68

    const filterLfo = ctx.createOscillator()
    const filterLfoDepth = ctx.createGain()
    filterLfo.type = 'sine'
    filterLfo.frequency.value = 0.075
    filterLfoDepth.gain.value = 60
    filterLfo.connect(filterLfoDepth)
    filterLfoDepth.connect(padFilter.frequency)

    const ampLfo = ctx.createOscillator()
    const ampLfoDepth = ctx.createGain()
    ampLfo.type = 'sine'
    ampLfo.frequency.value = 0.11
    ampLfoDepth.gain.value = 0.08
    const breathMod = ctx.createGain()
    breathMod.gain.value = 0.92
    ampLfo.connect(ampLfoDepth)
    ampLfoDepth.connect(breathMod.gain)

    const pans = [-0.38, 0.0, 0.38]
    const oscGains = [0.32, 0.26, 0.17]
    const oscTypes: OscillatorType[] = ['sine', 'triangle', 'sine']
    const oscs: OscillatorNode[] = []

    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      const pan = ctx.createStereoPanner()
      osc.type = oscTypes[i]
      osc.frequency.value = profile.freqs[i]
      osc.detune.value = (i - 1) * 3.5
      g.gain.value = oscGains[i]
      pan.pan.value = pans[i]
      osc.connect(g)
      g.connect(pan)
      pan.connect(padFilter)
      osc.start()
      oscs.push(osc)
    }

    const airSource = ctx.createBufferSource()
    airSource.buffer = this.brownNoiseBuffer
    airSource.loop = true
    const airFilter = ctx.createBiquadFilter()
    airFilter.type = 'bandpass'
    airFilter.frequency.value = profile.airFreq
    airFilter.Q.value = 1.1
    const airGain = ctx.createGain()
    airGain.gain.value = profile.airGain

    airSource.connect(airFilter)
    airFilter.connect(airGain)
    airGain.connect(breathMod)

    padFilter.connect(breathMod)
    breathMod.connect(bedGain)
    bedGain.connect(duckGain)

    const bedDry = ctx.createGain()
    const bedWet = ctx.createGain()
    bedDry.gain.value = 0.24
    bedWet.gain.value = 0.88
    duckGain.connect(bedDry)
    duckGain.connect(bedWet)
    bedDry.connect(this.dryBus)
    bedWet.connect(this.cathedralSend)

    filterLfo.start()
    ampLfo.start()
    airSource.start()

    this.ambientBed = {
      oscs: oscs as [OscillatorNode, OscillatorNode, OscillatorNode],
      lfos: [filterLfo, ampLfo],
      airSource,
      padFilter,
      airFilter,
      airGain,
      bedGain,
      duckGain,
    }
  }

  private morphAmbientBed(styleId: StyleId, durationSec = 1.8): void {
    if (!this.ctx || !this.ambientBed) return
    const now = this.ctx.currentTime
    const profile = AMBIENT_PROFILES[styleId]
    const tc = durationSec * 0.35

    for (let i = 0; i < 3; i++) {
      this.ambientBed.oscs[i].frequency.setTargetAtTime(profile.freqs[i], now, tc)
    }
    this.ambientBed.padFilter.frequency.setTargetAtTime(profile.padCutoff, now, tc)
    this.ambientBed.airFilter.frequency.setTargetAtTime(profile.airFreq, now, tc)
    this.ambientBed.airGain.gain.setTargetAtTime(profile.airGain, now, tc)
  }

  /**
   * IMAX Sidechain Breathing Duck: dips the ambient bed 70-85% during transition charge/climax
   * (especially deep vacuum contrast for singularity!) and smoothly swells back over 1.2s.
   */
  private applySidechainDuck(now: number, mode: TransitionMode, isShuffle = false): void {
    if (!this.ambientBed) return
    const g = this.ambientBed.duckGain.gain
    const dipLevel = mode === 'singularity' ? 0.14 : isShuffle ? 0.38 : 0.26
    const holdUntil =
      mode === 'singularity'
        ? now + 0.88
        : mode === 'cascade' || mode === 'constellation'
          ? now + 0.95
          : now + 0.78

    g.cancelScheduledValues(now)
    g.setValueAtTime(Math.max(0.1, g.value), now)
    g.linearRampToValueAtTime(dipLevel, now + 0.14)
    g.setValueAtTime(dipLevel, holdUntil)
    g.linearRampToValueAtTime(1.0, holdUntil + 1.2)
  }

  /**
   * Allocates an isolated per-transition sub-bus and smoothly cross-fades out any previous
   * active transition bus in 0.18s (zero muddy pile-up on rapid clicking!).
   */
  private allocateTransitionBus(ctx: AudioContext): VoiceRouter {
    const now = ctx.currentTime
    if (this.activeTransitionBus) {
      this.retireTransitionBus(this.activeTransitionBus, now, 0.18)
      this.activeTransitionBus = null
    }

    const dry = ctx.createGain()
    const chamber = ctx.createGain()
    const cathedral = ctx.createGain()
    const delay = ctx.createGain()
    dry.gain.value = 1.0
    chamber.gain.value = 1.0
    cathedral.gain.value = 1.0
    delay.gain.value = 1.0

    if (this.dryBus) dry.connect(this.dryBus)
    if (this.chamberSend) chamber.connect(this.chamberSend)
    if (this.cathedralSend) cathedral.connect(this.cathedralSend)
    if (this.delaySend) delay.connect(this.delaySend)

    const group: TransitionBusGroup = { dry, chamber, cathedral, delay }
    this.activeTransitionBus = group

    return (source: AudioNode, pan: number, sends: SpatialSends) =>
      this.connectToTargets(ctx, source, pan, sends, dry, chamber, cathedral, delay)
  }

  private retireTransitionBus(bus: TransitionBusGroup, now: number, fadeSec: number): void {
    this.retiringBuses.add(bus)
    for (const node of [bus.dry, bus.chamber, bus.cathedral, bus.delay]) {
      try {
        node.gain.cancelScheduledValues(now)
        node.gain.setValueAtTime(Math.max(0.0001, node.gain.value), now)
        node.gain.linearRampToValueAtTime(0.0001, now + fadeSec)
      } catch {
        // Ignore if context already closing
      }
    }
    bus.cleanupTimerId = window.setTimeout(() => {
      this.disconnectTransitionBus(bus)
      this.retiringBuses.delete(bus)
    }, Math.ceil((fadeSec + 0.06) * 1000))
  }

  private disconnectTransitionBus(bus: TransitionBusGroup): void {
    if (bus.cleanupTimerId !== undefined) {
      window.clearTimeout(bus.cleanupTimerId)
      bus.cleanupTimerId = undefined
    }
    for (const node of [bus.dry, bus.chamber, bus.cathedral, bus.delay]) {
      try {
        node.disconnect()
      } catch {
        // Ignore already disconnected nodes
      }
    }
  }

  private connectToTargets(
    ctx: AudioContext,
    source: AudioNode,
    pan: number,
    sends: SpatialSends,
    dryTarget: AudioNode,
    chamberTarget: AudioNode,
    cathedralTarget: AudioNode,
    delayTarget: AudioNode,
  ): StereoPannerNode {
    const panner = ctx.createStereoPanner()
    panner.pan.value = Math.max(-0.68, Math.min(0.68, pan))
    source.connect(panner)

    if (sends.dry > 0.001) {
      const g = ctx.createGain()
      g.gain.value = sends.dry
      panner.connect(g)
      g.connect(dryTarget)
    }
    if (sends.chamber > 0.001) {
      const g = ctx.createGain()
      g.gain.value = sends.chamber
      panner.connect(g)
      g.connect(chamberTarget)
    }
    if (sends.cathedral > 0.001) {
      const g = ctx.createGain()
      g.gain.value = sends.cathedral
      panner.connect(g)
      g.connect(cathedralTarget)
    }
    if ((sends.delay ?? 0) > 0.001) {
      const g = ctx.createGain()
      g.gain.value = sends.delay ?? 0
      panner.connect(g)
      g.connect(delayTarget)
    }
    return panner
  }

  private createDirectRouter(ctx: AudioContext): VoiceRouter {
    return (source: AudioNode, pan: number, sends: SpatialSends) => {
      if (!this.dryBus || !this.chamberSend || !this.cathedralSend || !this.delaySend) return null
      return this.connectToTargets(
        ctx,
        source,
        pan,
        sends,
        this.dryBus,
        this.chamberSend,
        this.cathedralSend,
        this.delaySend,
      )
    }
  }

  private jitter(msRange = 10): number {
    return ((Math.random() * 2 - 1) * msRange) / 1000
  }

  public setEnabled(next: boolean): void {
    this.enabled = next
    if (next) {
      const ctx = this.ensureContext()
      if (ctx) {
        const now = ctx.currentTime
        if (this.masterGain) {
          this.masterGain.gain.cancelScheduledValues(now)
          this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now)
          this.masterGain.gain.linearRampToValueAtTime(this.getEffectiveMasterGain(), now + 0.14)
        }
        if (this.ambientBed) {
          this.morphAmbientBed(this.currentStyle, 0.4)
          this.ambientBed.bedGain.gain.cancelScheduledValues(now)
          this.ambientBed.bedGain.gain.setValueAtTime(
            Math.max(0.0001, this.ambientBed.bedGain.gain.value),
            now,
          )
          this.ambientBed.bedGain.gain.linearRampToValueAtTime(AMBIENT_BED_LEVEL, now + 1.1)
        }
        this.playUiClick(true)
      }
    } else if (this.ctx) {
      const now = this.ctx.currentTime
      if (this.activeTransitionBus) {
        this.retireTransitionBus(this.activeTransitionBus, now, 0.18)
        this.activeTransitionBus = null
      }
      if (this.ambientBed) {
        this.ambientBed.bedGain.gain.cancelScheduledValues(now)
        this.ambientBed.bedGain.gain.setValueAtTime(
          Math.max(0.0001, this.ambientBed.bedGain.gain.value),
          now,
        )
        this.ambientBed.bedGain.gain.linearRampToValueAtTime(0.0001, now + 0.42)
      }
      if (this.masterGain) {
        this.masterGain.gain.cancelScheduledValues(now)
        this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now)
        this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.42)
      }
    }
  }

  public isEnabled(): boolean {
    return this.enabled
  }

  public setVolume(normalized: number): void {
    this.volume = Math.max(0, Math.min(1, normalized))
    if (this.ctx && this.masterGain && this.enabled) {
      const now = this.ctx.currentTime
      this.masterGain.gain.cancelScheduledValues(now)
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now)
      this.masterGain.gain.linearRampToValueAtTime(this.getEffectiveMasterGain(), now + 0.06)
    }
  }

  public getVolume(): number {
    return this.volume
  }

  /**
   * Dual-layer cinema transition engine:
   *  - Allocates an isolated transitionBus (smoothly fading out any interrupted transition in 0.18s)
   *  - Ducks the ambient bed for IMAX dynamic headroom
   *  - Schedules Act 1/2/3 Kinetic Foley locked to the target style's harmonic scale
   *  - Blooms the target Material Soul right on the exact visual metamorphosis beat
   */
  public playStyleTransition(styleId: StyleId, mode: TransitionMode = 'orbital'): void {
    this.currentStyle = styleId
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx || !this.whiteNoiseBuffer || !this.brownNoiseBuffer) return

    const now = ctx.currentTime + 0.015
    const route = this.allocateTransitionBus(ctx)

    this.morphAmbientBed(styleId, 1.8)
    this.applySidechainDuck(now, mode, false)

    this.scheduleKineticFoley(ctx, route, mode, styleId, now)
    this.scheduleMaterialSoul(ctx, route, styleId, now + SOUL_DELAY_BY_MODE[mode])
  }

  /**
   * 8 Bespoke 3-Act Cinema Transition Choreographies — 100% Scale-Locked to STYLE_SCALES[styleId].
   */
  private scheduleKineticFoley(
    ctx: AudioContext,
    route: VoiceRouter,
    mode: TransitionMode,
    styleId: StyleId,
    now: number,
  ): void {
    if (!this.whiteNoiseBuffer || !this.brownNoiseBuffer) return
    const scale = STYLE_SCALES[styleId]

    switch (mode) {
      // =======================================================================
      // 1. ORBITAL VORTEX (1.65s · Soul +0.56s)
      // =======================================================================
      case 'orbital': {
        // Act 1 (0.00-0.50s): Stereo counter-panning Doppler centrifugal whooshes + rising high starwind
        spawnDopplerNoise(ctx, route, this.brownNoiseBuffer, {
          startTime: now,
          duration: 0.5,
          filterType: 'bandpass',
          freqStart: 240,
          freqMid: 1180,
          freqMidRatio: 0.58,
          freqEnd: 460,
          q: 1.5,
          peakGain: 0.145,
          attack: 0.12,
          panStart: -0.68,
          panEnd: 0.68,
          sends: { dry: 0.55, chamber: 0.45, cathedral: 0.72, delay: 0.14 },
        })
        spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
          startTime: now + 0.02,
          duration: 0.48,
          filterType: 'bandpass',
          freqStart: 1250,
          freqMid: 520,
          freqMidRatio: 0.55,
          freqEnd: 1680,
          q: 2.0,
          peakGain: 0.072,
          attack: 0.14,
          panStart: 0.68,
          panEnd: -0.68,
          sends: { dry: 0.46, chamber: 0.35, cathedral: 0.8, delay: 0.22 },
        })

        // Act 2 (0.50-0.92s): Bullet-time hush + 6 stereo FM crystal flip glints in target high scale
        spawnDopplerNoise(ctx, route, this.brownNoiseBuffer, {
          startTime: now + 0.46,
          duration: 0.44,
          filterType: 'lowpass',
          freqStart: 320,
          freqEnd: 150,
          q: 0.8,
          peakGain: 0.085,
          attack: 0.12,
          panStart: 0,
          sends: { dry: 0.4, chamber: 0.2, cathedral: 0.78, delay: 0 },
        })
        for (let i = 0; i < 6; i++) {
          const gt = now + 0.5 + i * 0.072 + Math.max(0, this.jitter(8))
          const pan = (i % 2 === 0 ? -1 : 1) * (0.28 + (i % 3) * 0.18)
          const freq = pickScaleNote(scale.high, i)
          playModalChime(ctx, route, this.whiteNoiseBuffer, {
            freq,
            startTime: gt,
            decaySec: 0.46,
            gain: 0.048,
            ratios: scale.modalRatios,
            pan,
            strikeGain: 0.22,
            fmDepth: 34,
            sends: { dry: 0.42, chamber: 0.32, cathedral: 0.72, delay: 0.52 },
          })
        }

        // Act 3 (1.00-1.42s): Cinema Sub-Drop gravity lock (102 -> 38Hz) + 5 rapid petal lock ticks
        playCinemaSubDrop(ctx, route, this.brownNoiseBuffer, {
          startTime: now + 1.0,
          startHz: 102,
          endHz: 38,
          dropSec: 0.26,
          tailSec: 0.48,
          gain: 0.28,
          airGain: 0.52,
        })
        for (let i = 0; i < 5; i++) {
          const lt = now + 1.03 + i * 0.068
          const pan = (i % 2 === 0 ? -1 : 1) * (0.36 - i * 0.07)
          spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
            startTime: lt,
            duration: 0.008,
            filterType: 'bandpass',
            freqStart: 2200 + i * 240,
            freqEnd: 1750 + i * 200,
            q: 4.5,
            peakGain: 0.056,
            attack: 0.001,
            panStart: pan,
            sends: { dry: 0.8, chamber: 0.72, cathedral: 0.18, delay: 0.12 },
          })
        }
        break
      }

      // =======================================================================
      // 2. PHASE EROSION (1.50s · Soul +0.40s)
      // =======================================================================
      case 'phase_burn': {
        // Act 1 (0.00-0.22s): Warm nuclear heart throb (58Hz swell) + pre-wave breath
        const pulse = ctx.createOscillator()
        const pEnv = ctx.createGain()
        pulse.type = 'sine'
        pulse.frequency.setValueAtTime(58, now)
        pulse.frequency.exponentialRampToValueAtTime(Math.max(44, scale.rootHz), now + 0.22)
        pEnv.gain.setValueAtTime(0.0001, now)
        pEnv.gain.linearRampToValueAtTime(0.2, now + 0.07)
        pEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.34)
        pulse.connect(pEnv)
        route(pEnv, 0, { dry: 0.85, chamber: 0.32, cathedral: 0.48, delay: 0 })
        pulse.start(now)
        pulse.stop(now + 0.38)

        // Act 2 (0.14-1.20s): Dual parallel formant bandpass sphere waves widening 0 -> ±0.68
        for (const side of [-1, 1]) {
          spawnDopplerNoise(ctx, route, this.brownNoiseBuffer, {
            startTime: now + 0.14,
            duration: 1.06,
            filterType: 'bandpass',
            freqStart: 200,
            freqMid: 2100,
            freqMidRatio: 0.46,
            freqEnd: 380,
            q: 3.1,
            peakGain: 0.135,
            attack: 0.24,
            panStart: side * 0.06,
            panEnd: side * 0.68,
            sends: { dry: 0.56, chamber: 0.42, cathedral: 0.86, delay: 0.2 },
          })
          spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
            startTime: now + 0.18,
            duration: 0.96,
            filterType: 'bandpass',
            freqStart: 420,
            freqMid: 2850,
            freqMidRatio: 0.44,
            freqEnd: 680,
            q: 4.2,
            peakGain: 0.052,
            attack: 0.2,
            panStart: side * 0.08,
            panEnd: side * 0.64,
            sends: { dry: 0.42, chamber: 0.3, cathedral: 0.82, delay: 0.3 },
          })
        }

        // Act 2-3 (0.18-1.18s): 18 style-adaptive wavefront shedding micro-particles
        for (let i = 0; i < 18; i++) {
          const frac = i / 17
          const pt = now + 0.18 + frac * 0.98 + Math.max(0, this.jitter(14))
          const pan = (Math.random() * 2 - 1) * (0.18 + frac * 0.5)

          if (styleId === 'magma') {
            // Crisp charcoal ember crackles
            spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
              startTime: pt,
              duration: 0.0038 + Math.random() * 0.0025,
              filterType: 'bandpass',
              freqStart: 2600 + Math.random() * 2800,
              freqEnd: 2000 + Math.random() * 1400,
              q: 2.8,
              peakGain: 0.095,
              attack: 0.0006,
              panStart: pan,
              sends: { dry: 0.82, chamber: 0.62, cathedral: 0.24, delay: 0.06 },
            })
          } else if (styleId === 'mercury') {
            // Liquid chrome micro-bubble drops
            const drop = ctx.createOscillator()
            const dEnv = ctx.createGain()
            const f = pickScaleNote(scale.high, i) * (0.95 + Math.random() * 0.1)
            drop.type = 'sine'
            drop.frequency.setValueAtTime(f * 0.82, pt)
            drop.frequency.exponentialRampToValueAtTime(f * 1.18, pt + 0.032)
            dEnv.gain.setValueAtTime(0.0001, pt)
            dEnv.gain.linearRampToValueAtTime(0.036, pt + 0.004)
            dEnv.gain.exponentialRampToValueAtTime(0.0001, pt + 0.085)
            drop.connect(dEnv)
            route(dEnv, pan, { dry: 0.56, chamber: 0.65, cathedral: 0.45, delay: 0.28 })
            drop.start(pt)
            drop.stop(pt + 0.1)
          } else if (styleId === 'celadon') {
            // Porcelain / stone delicate taps
            spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
              startTime: pt,
              duration: 0.007,
              filterType: 'bandpass',
              freqStart: 2200 + (i % 5) * 320,
              freqEnd: 1850 + (i % 5) * 240,
              q: 9.0,
              peakGain: 0.056,
              attack: 0.001,
              panStart: pan,
              sends: { dry: 0.6, chamber: 0.72, cathedral: 0.46, delay: 0.26 },
            })
          } else if (styleId === 'prism') {
            // Crystalline ice-fracture glints
            const f = pickScaleNote(scale.high, i, 1.5)
            const ice = ctx.createOscillator()
            const iEnv = ctx.createGain()
            ice.type = 'sine'
            ice.frequency.setValueAtTime(Math.min(4800, f), pt)
            iEnv.gain.setValueAtTime(0.0001, pt)
            iEnv.gain.linearRampToValueAtTime(0.032, pt + 0.002)
            iEnv.gain.exponentialRampToValueAtTime(0.0001, pt + 0.12)
            ice.connect(iEnv)
            route(iEnv, pan, { dry: 0.48, chamber: 0.45, cathedral: 0.72, delay: 0.44 })
            ice.start(pt)
            ice.stop(pt + 0.14)
          } else {
            // Telemetry / Chimera high-freq precision LiDAR crystal grains
            spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
              startTime: pt,
              duration: 0.009,
              filterType: 'bandpass',
              freqStart: 2800 + (i % 6) * 420,
              freqEnd: 2400 + (i % 6) * 350,
              q: 8.5,
              peakGain: 0.062,
              attack: 0.001,
              panStart: pan,
              sends: { dry: 0.65, chamber: 0.58, cathedral: 0.4, delay: 0.34 },
            })
          }
        }
        break
      }

      // =======================================================================
      // 3. LIDAR LASER PRINT (1.60s · Soul +0.80s)
      // =======================================================================
      case 'laser_print': {
        // Act 1 (0.00-0.64s): Warm sci-fi harmonic upward scan sweep (scale-locked) + optical air hiss
        const scanDur = 0.62
        const oscA = ctx.createOscillator()
        const oscB = ctx.createOscillator()
        const bp = ctx.createBiquadFilter()
        const env = ctx.createGain()
        oscA.type = 'triangle'
        oscB.type = 'sine'
        oscA.frequency.setValueAtTime(scale.mid[0], now)
        oscA.frequency.exponentialRampToValueAtTime(scale.high[0] * 1.5, now + scanDur)
        oscB.frequency.setValueAtTime(scale.mid[0] * 1.5, now)
        oscB.frequency.exponentialRampToValueAtTime(scale.high[2] * 1.5, now + scanDur)

        bp.type = 'bandpass'
        bp.Q.value = 1.85
        bp.frequency.setValueAtTime(420, now)
        bp.frequency.exponentialRampToValueAtTime(1650, now + scanDur)

        env.gain.setValueAtTime(0.0001, now)
        env.gain.linearRampToValueAtTime(0.095, now + 0.14)
        env.gain.exponentialRampToValueAtTime(0.0001, now + scanDur)

        oscA.connect(bp)
        oscB.connect(bp)
        bp.connect(env)
        route(env, -0.06, { dry: 0.48, chamber: 0.48, cathedral: 0.72, delay: 0.24 })
        oscA.start(now)
        oscB.start(now)
        oscA.stop(now + scanDur + 0.04)
        oscB.stop(now + scanDur + 0.04)

        spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
          startTime: now + 0.02,
          duration: scanDur,
          filterType: 'bandpass',
          freqStart: 1300,
          freqEnd: 3400,
          q: 3.6,
          peakGain: 0.042,
          attack: 0.12,
          panStart: -0.42,
          panEnd: 0.42,
          sends: { dry: 0.45, chamber: 0.55, cathedral: 0.58, delay: 0.2 },
        })

        // Act 2 (0.64-0.78s): 26ms-spaced symmetric L -> C -> R optical apex triad lock (target scale!)
        const apexTriad: Array<[number, number, number]> = [
          [0.64, pickScaleNote(scale.high, 1), -0.44],
          [0.666, pickScaleNote(scale.high, 3), 0.0],
          [0.692, pickScaleNote(scale.high, 5), 0.44],
        ]
        for (const [off, freq, pan] of apexTriad) {
          const at = now + off
          const o = ctx.createOscillator()
          const e = ctx.createGain()
          o.type = 'sine'
          o.frequency.setValueAtTime(freq, at)
          e.gain.setValueAtTime(0.0001, at)
          e.gain.linearRampToValueAtTime(0.072, at + 0.003)
          e.gain.exponentialRampToValueAtTime(0.0001, at + 0.22)
          o.connect(e)
          route(e, pan, { dry: 0.58, chamber: 0.6, cathedral: 0.62, delay: 0.46 })
          o.start(at)
          o.stop(at + 0.26)
        }

        // Act 3 (0.80-1.48s): 12 ASMR quantized micro-piezo print pulses + descending lattice tones
        for (let i = 0; i < 12; i++) {
          const frac = i / 11
          const pt = now + 0.8 + frac * 0.66
          const pan = (i % 2 === 0 ? -1 : 1) * (0.16 + (i % 3) * 0.17)
          const clickFreq = 3600 * Math.pow(1050 / 3600, frac)

          // Tactile piezo micro-click into crisp chamber
          spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
            startTime: pt,
            duration: 0.009,
            filterType: 'bandpass',
            freqStart: clickFreq,
            freqEnd: clickFreq * 0.84,
            q: 6.2,
            peakGain: 0.064,
            attack: 0.0008,
            panStart: pan,
            sends: { dry: 0.78, chamber: 0.78, cathedral: 0.22, delay: 0.24 },
          })

          // Descending scale-locked lattice print ping tracing top-to-bottom materialization
          const noteIdx = Math.max(0, scale.high.length - 1 - Math.floor(frac * scale.high.length))
          const pingFreq = scale.high[noteIdx]
          const ping = ctx.createOscillator()
          const pEnv = ctx.createGain()
          ping.type = 'sine'
          ping.frequency.setValueAtTime(pingFreq, pt)
          pEnv.gain.setValueAtTime(0.0001, pt)
          pEnv.gain.linearRampToValueAtTime(0.036, pt + 0.002)
          pEnv.gain.exponentialRampToValueAtTime(0.0001, pt + 0.075)
          ping.connect(pEnv)
          route(pEnv, pan, { dry: 0.52, chamber: 0.62, cathedral: 0.44, delay: 0.34 })
          ping.start(pt)
          ping.stop(pt + 0.09)
        }
        break
      }

      // =======================================================================
      // 4. ARMILLARY COUNTER-VORTEX (1.55s · Soul +0.56s)
      // =======================================================================
      case 'counter_vortex': {
        // Act 1 (0.00-0.68s): 3 counter-spinning gyroscope airflows + precision brass/metal gyro hum
        const airSpecs: Array<[number, number, number, number, number]> = [
          [0.0, 0.68, 280, 1280, -0.66],
          [0.03, 0.65, 1180, 340, 0.66],
          [0.06, 0.62, 520, 1620, -0.34],
        ]
        for (const [off, dur, f0, f1, pan0] of airSpecs) {
          spawnDopplerNoise(ctx, route, off === 0 ? this.brownNoiseBuffer : this.whiteNoiseBuffer, {
            startTime: now + off,
            duration: dur,
            filterType: 'bandpass',
            freqStart: f0,
            freqEnd: f1,
            q: 2.2,
            peakGain: off === 0 ? 0.12 : 0.065,
            attack: 0.14,
            panStart: pan0,
            panEnd: -pan0,
            sends: { dry: 0.52, chamber: 0.52, cathedral: 0.72, delay: 0.16 },
          })
        }

        // Precision metallic gyroscope harmonic hum (scale root + fifth)
        for (const [f0, amp, pan] of [
          [scale.bass[0], 0.12, -0.22],
          [scale.bass[1], 0.075, 0.22],
        ] as const) {
          const gOsc = ctx.createOscillator()
          const gEnv = ctx.createGain()
          gOsc.type = 'triangle'
          gOsc.frequency.setValueAtTime(f0, now + 0.03)
          gOsc.frequency.exponentialRampToValueAtTime(f0 * 1.28, now + 0.44)
          gOsc.frequency.exponentialRampToValueAtTime(f0 * 0.94, now + 0.72)
          gEnv.gain.setValueAtTime(0.0001, now + 0.03)
          gEnv.gain.linearRampToValueAtTime(amp, now + 0.18)
          gEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.78)
          gOsc.connect(gEnv)
          route(gEnv, pan, { dry: 0.62, chamber: 0.48, cathedral: 0.56, delay: 0 })
          gOsc.start(now + 0.03)
          gOsc.stop(now + 0.84)
        }

        // Act 2 (0.50 / 0.60 / 0.70s): 3 rising FM metal flash accents locking inner/mid/outer swaps
        const tierFlash: Array<[number, number, number]> = [
          [0.5, scale.chord[0] * 2, -0.34],
          [0.6, scale.chord[1] * 2, 0.34],
          [0.7, scale.chord[2] * 2, 0.0],
        ]
        for (const [off, freq, pan] of tierFlash) {
          playModalChime(ctx, route, this.whiteNoiseBuffer, {
            freq: Math.min(1800, freq),
            startTime: now + off,
            decaySec: 0.62,
            gain: 0.068,
            ratios: [1.0, 1.414, 2.92],
            pan,
            strikeGain: 0.36,
            fmDepth: 55,
            sends: { dry: 0.52, chamber: 0.58, cathedral: 0.68, delay: 0.36 },
          })
        }

        // Act 3 (0.90 / 1.04 / 1.18s): 3 heavy precision maglev mechanical detent locks ("click-thud")
        const magLocks: Array<[number, number, number, number, number, number]> = [
          [0.9, 215, 82, 3300, -0.26, 0.21],
          [1.04, 172, 66, 2850, 0.26, 0.24],
          [1.18, 134, 46, 2350, 0.0, 0.29],
        ]
        for (const [off, f0, f1, latchHz, pan, amp] of magLocks) {
          const lt = now + off
          const body = ctx.createOscillator()
          const bEnv = ctx.createGain()
          body.type = 'sine'
          body.frequency.setValueAtTime(f0, lt)
          body.frequency.exponentialRampToValueAtTime(f1, lt + 0.14)
          bEnv.gain.setValueAtTime(0.0001, lt)
          bEnv.gain.linearRampToValueAtTime(amp, lt + 0.003)
          bEnv.gain.exponentialRampToValueAtTime(0.0001, lt + 0.26)
          body.connect(bEnv)
          route(bEnv, pan, { dry: 0.92, chamber: 0.52, cathedral: 0.35, delay: 0 })
          body.start(lt)
          body.stop(lt + 0.3)

          spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
            startTime: lt,
            duration: 0.0044,
            filterType: 'bandpass',
            freqStart: latchHz,
            freqEnd: latchHz * 0.82,
            q: 3.8,
            peakGain: 0.105,
            attack: 0.0005,
            panStart: pan,
            sends: { dry: 0.9, chamber: 0.82, cathedral: 0.16, delay: 0.1 },
          })
        }
        break
      }

      // =======================================================================
      // 5. SINGULARITY SUPERNOVA (1.70s · Soul +0.78s · Dynamic Contrast King!)
      // =======================================================================
      case 'singularity': {
        // Act 1 (0.00-0.62s): True exponential reverse-tape gravitational suction collapsing ±0.68 -> 0.0
        for (const side of [-1, 1]) {
          playReverseSwell(ctx, route, this.brownNoiseBuffer, {
            startTime: now,
            durationSec: 0.62,
            freqStart: 1800,
            freqEnd: 82,
            q: 1.9,
            peakGain: 0.185,
            panStart: side * 0.68,
            panEnd: 0.0,
            sends: { dry: 0.68, chamber: 0.45, cathedral: 0.62, delay: 0 },
            harmonicStartHz: side === -1 ? scale.bass[2] : undefined,
            harmonicEndHz: side === -1 ? 46 : undefined,
            harmonicGain: side === -1 ? 0.16 : 0,
          })
        }

        // Act 2 (0.62-0.77s): 150ms IMAX vacuum silence + single tiny icy heartbeat glint at 0.70s!
        const hbTime = now + 0.7
        const hb = ctx.createOscillator()
        const hbEnv = ctx.createGain()
        hb.type = 'sine'
        hb.frequency.setValueAtTime(pickScaleNote(scale.high, 4), hbTime)
        hbEnv.gain.setValueAtTime(0.0001, hbTime)
        hbEnv.gain.linearRampToValueAtTime(0.036, hbTime + 0.003)
        hbEnv.gain.exponentialRampToValueAtTime(0.0001, hbTime + 0.065)
        hb.connect(hbEnv)
        route(hbEnv, 0, { dry: 0.6, chamber: 0.45, cathedral: 0.25, delay: 0 })
        hb.start(hbTime)
        hb.stop(hbTime + 0.075)

        // Act 3 (0.78-1.65s): Supernova Genesis Blast — thunderous 122->32Hz sub-drop + wide nebula + chord!
        const blastT = now + 0.78
        playCinemaSubDrop(ctx, route, this.brownNoiseBuffer, {
          startTime: blastT,
          startHz: 122,
          endHz: 32,
          dropSec: 0.36,
          tailSec: 0.78,
          gain: 0.36,
          airGain: 0.68,
        })

        // Wide stereo exploding high-freq nebula storm pouring into 3.4s cathedral
        for (const side of [-1, 1]) {
          spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
            startTime: blastT + 0.008,
            duration: 0.86,
            filterType: 'bandpass',
            freqStart: 4200,
            freqMid: 2100,
            freqMidRatio: 0.38,
            freqEnd: 920,
            q: 1.9,
            peakGain: 0.095,
            attack: 0.014,
            panStart: side * 0.08,
            panEnd: side * 0.68,
            sends: { dry: 0.34, chamber: 0.3, cathedral: 1.0, delay: 0.42 },
          })
        }

        // Grand lush target-style genesis bloom chord swelling into the cathedral
        const chordPans = [-0.58, -0.2, 0.22, 0.6]
        scale.chord.forEach((freq, idx) => {
          const ct = blastT + 0.015 + idx * 0.022
          const osc = ctx.createOscillator()
          const over = ctx.createOscillator()
          const oGain = ctx.createGain()
          const env = ctx.createGain()
          osc.type = 'sine'
          over.type = 'triangle'
          osc.frequency.setValueAtTime(freq * (idx >= 2 ? 2 : 1), ct)
          over.frequency.setValueAtTime(freq * (idx >= 2 ? 4 : 2), ct)
          oGain.gain.value = 0.14
          env.gain.setValueAtTime(0.0001, ct)
          env.gain.linearRampToValueAtTime(0.072 - idx * 0.008, ct + 0.035)
          env.gain.exponentialRampToValueAtTime(0.0001, ct + 1.55)
          osc.connect(env)
          over.connect(oGain)
          oGain.connect(env)
          route(env, chordPans[idx] ?? 0, { dry: 0.34, chamber: 0.2, cathedral: 1.0, delay: 0.44 })
          osc.start(ct)
          over.start(ct)
          osc.stop(ct + 1.62)
          over.stop(ct + 1.62)
        })
        break
      }

      // =======================================================================
      // 6. CHRONO LATTICE CONSTELLATION (1.75s · Soul +0.62s · Ethereal Harp!)
      // =======================================================================
      case 'constellation': {
        // Act 1 (0.00-0.52s): Fast vector deployment airflow + 7 Karplus-Strong physical harp plucks!
        spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
          startTime: now,
          duration: 0.46,
          filterType: 'bandpass',
          freqStart: 900,
          freqEnd: 2900,
          q: 2.8,
          peakGain: 0.048,
          attack: 0.08,
          panStart: -0.45,
          panEnd: 0.45,
          sends: { dry: 0.4, chamber: 0.45, cathedral: 0.78, delay: 0.26 },
        })
        const deployPans = [-0.6, 0.56, -0.38, 0.42, -0.22, 0.24, 0.0]
        for (let i = 0; i < 7; i++) {
          const dt = now + 0.02 + i * 0.068 + Math.max(0, this.jitter(6))
          playPluckedString(ctx, route, {
            freq: pickScaleNote(scale.mid, i, i >= 5 ? 2 : 1),
            startTime: dt,
            durationSec: 0.95,
            gain: 0.088,
            brightness: scale.stringBrightness,
            pan: deployPans[i],
            sends: { dry: 0.46, chamber: 0.38, cathedral: 0.86, delay: 0.52 },
          })
        }

        // Act 2 (0.52-1.08s): 14 silky Karplus-Strong longitude-aurora harp sweep notes (-0.68 -> +0.68)
        spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
          startTime: now + 0.52,
          duration: 0.56,
          filterType: 'bandpass',
          freqStart: 1900,
          freqMid: 3500,
          freqMidRatio: 0.5,
          freqEnd: 2100,
          q: 6.8,
          peakGain: 0.048,
          attack: 0.08,
          panStart: -0.68,
          panEnd: 0.68,
          sends: { dry: 0.32, chamber: 0.22, cathedral: 0.94, delay: 0.46 },
        })
        for (let i = 0; i < 14; i++) {
          const frac = i / 13
          const st = now + 0.52 + frac * 0.54
          const pan = -0.68 + frac * 1.36
          const freq = pickScaleNote(scale.high, i)
          playPluckedString(ctx, route, {
            freq,
            startTime: st,
            durationSec: 0.82,
            gain: 0.068,
            brightness: Math.min(0.8, scale.stringBrightness + 0.14),
            pan,
            sends: { dry: 0.38, chamber: 0.26, cathedral: 0.92, delay: 0.62 },
          })
        }

        // Act 3 (1.10-1.58s): Star-cage shatter dust + 6 crisp magnetic queue alignment micro-locks
        spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
          startTime: now + 1.1,
          duration: 0.36,
          filterType: 'highpass',
          freqStart: 3200,
          freqEnd: 1800,
          q: 1.2,
          peakGain: 0.036,
          attack: 0.03,
          panStart: 0.3,
          panEnd: -0.3,
          sends: { dry: 0.42, chamber: 0.48, cathedral: 0.72, delay: 0.28 },
        })
        for (let i = 0; i < 6; i++) {
          const lt = now + 1.16 + i * 0.066
          const pan = (i % 2 === 0 ? -1 : 1) * Math.max(0.05, 0.38 - i * 0.06)
          spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
            startTime: lt,
            duration: 0.0055,
            filterType: 'bandpass',
            freqStart: 2500 + i * 240,
            freqEnd: 2100 + i * 200,
            q: 5.2,
            peakGain: 0.054,
            attack: 0.0006,
            panStart: pan,
            sends: { dry: 0.82, chamber: 0.78, cathedral: 0.2, delay: 0.16 },
          })
        }
        break
      }

      // =======================================================================
      // 7. PETAL CASCADE (1.75s · Soul +0.82s · Romantic Wind-Chime Waterfall!)
      // =======================================================================
      case 'cascade': {
        // Act 1 (0.00-0.68s): Soft silken descending breeze + 10 descending porcelain/wood chimes
        spawnDopplerNoise(ctx, route, this.brownNoiseBuffer, {
          startTime: now,
          duration: 0.68,
          filterType: 'bandpass',
          freqStart: 1650,
          freqEnd: 460,
          q: 1.35,
          peakGain: 0.088,
          attack: 0.12,
          panStart: -0.44,
          panEnd: 0.48,
          sends: { dry: 0.4, chamber: 0.3, cathedral: 0.9, delay: 0.18 },
        })
        for (let i = 0; i < 10; i++) {
          const frac = i / 9
          const ct = now + 0.03 + frac * 0.6 + Math.max(0, this.jitter(12))
          const pan = -0.52 + frac * 1.04 + this.jitter(45)
          const idx = Math.max(0, scale.high.length - 1 - Math.floor(frac * (scale.high.length - 1)))
          const freq = scale.high[idx] * (i >= 7 ? 0.5 : 1.0)
          playModalChime(ctx, route, this.whiteNoiseBuffer, {
            freq,
            startTime: ct,
            decaySec: 0.78,
            gain: 0.044 - frac * 0.006,
            ratios: [1.0, 2.756, 5.404], // Warm marimba / porcelain chime
            pan,
            strikeGain: 0.18,
            sends: { dry: 0.34, chamber: 0.36, cathedral: 0.94, delay: 0.44 },
          })
        }

        // Act 2-3 (0.72-1.55s): Rising silk updraft (180 -> 2800Hz) + 12 spiraling Karplus-Strong crystal beads!
        spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
          startTime: now + 0.72,
          duration: 0.82,
          filterType: 'bandpass',
          freqStart: 180,
          freqMid: 1450,
          freqMidRatio: 0.55,
          freqEnd: 2800,
          q: 1.75,
          peakGain: 0.078,
          attack: 0.18,
          panStart: -0.32,
          panEnd: 0.32,
          sends: { dry: 0.4, chamber: 0.32, cathedral: 0.94, delay: 0.28 },
        })
        const ascendingPool = [...scale.mid, ...scale.high]
        for (let i = 0; i < 12; i++) {
          const frac = i / 11
          const bt = now + 0.74 + frac * 0.76 + Math.max(0, this.jitter(8))
          const spiralPan = Math.sin(i * 1.35) * 0.58
          const noteIdx = Math.min(ascendingPool.length - 1, Math.floor(frac * ascendingPool.length))
          playPluckedString(ctx, route, {
            freq: ascendingPool[noteIdx],
            startTime: bt,
            durationSec: 0.88,
            gain: 0.074,
            brightness: Math.min(0.76, scale.stringBrightness + 0.1),
            pan: spiralPan,
            sends: { dry: 0.38, chamber: 0.32, cathedral: 0.94, delay: 0.58 },
          })
        }
        break
      }

      // =======================================================================
      // 8. DIMENSIONAL RIFT FOLD (1.65s · Soul +0.64s · Ceremonial Mirror Clap!)
      // =======================================================================
      case 'rift_fold': {
        // Act 1 (0.00-0.54s): Center sharp crystalline spatial tear + symmetric twin wing whooshes to ±0.68
        spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
          startTime: now,
          duration: 0.16,
          filterType: 'bandpass',
          freqStart: 4200,
          freqEnd: 1950,
          q: 6.5,
          peakGain: 0.082,
          attack: 0.008,
          panStart: 0.0,
          sends: { dry: 0.62, chamber: 0.65, cathedral: 0.72, delay: 0.34 },
        })
        for (const side of [-1, 1]) {
          spawnDopplerNoise(ctx, route, this.brownNoiseBuffer, {
            startTime: now + 0.04,
            duration: 0.5,
            filterType: 'bandpass',
            freqStart: 240,
            freqMid: 1080,
            freqMidRatio: 0.52,
            freqEnd: 480,
            q: 1.55,
            peakGain: 0.13,
            attack: 0.14,
            panStart: side * 0.06,
            panEnd: side * 0.68,
            sends: { dry: 0.56, chamber: 0.42, cathedral: 0.84, delay: 0.16 },
          })
        }

        // Act 2 (0.58-0.94s): Twin warm harmonic light-streams sweeping inward from ±0.68 -> 0.0
        for (const side of [-1, 1]) {
          const fStart = side === -1 ? scale.mid[0] : scale.mid[Math.min(2, scale.mid.length - 1)]
          const osc = ctx.createOscillator()
          const lp = ctx.createBiquadFilter()
          const env = ctx.createGain()
          osc.type = 'triangle'
          osc.frequency.setValueAtTime(fStart, now + 0.58)
          osc.frequency.exponentialRampToValueAtTime(fStart * 1.5, now + 0.94)
          lp.type = 'lowpass'
          lp.frequency.setValueAtTime(680, now + 0.58)
          lp.frequency.exponentialRampToValueAtTime(2200, now + 0.94)
          env.gain.setValueAtTime(0.0001, now + 0.58)
          env.gain.linearRampToValueAtTime(0.082, now + 0.78)
          env.gain.exponentialRampToValueAtTime(0.0001, now + 0.98)
          osc.connect(lp)
          lp.connect(env)
          const p = route(env, side * 0.68, { dry: 0.48, chamber: 0.38, cathedral: 0.82, delay: 0.28 })
          if (p) {
            p.pan.setValueAtTime(side * 0.68, now + 0.58)
            p.pan.linearRampToValueAtTime(0.0, now + 0.94)
          }
          osc.start(now + 0.58)
          osc.stop(now + 1.02)
        }

        // Act 3 (0.98-1.45s): Grand center-stereo mirror crystal clap resonance + 1.16s portal seal
        const clapT = now + 0.98
        // Crisp luminous crystal clap transient + solid sub foundation
        playCinemaSubDrop(ctx, route, this.brownNoiseBuffer, {
          startTime: clapT,
          startHz: 112,
          endHz: 44,
          dropSec: 0.18,
          tailSec: 0.36,
          gain: 0.22,
          airGain: 0.42,
        })
        playModalChime(ctx, route, this.whiteNoiseBuffer, {
          freq: scale.chord[0] * 2,
          startTime: clapT,
          decaySec: 1.35,
          gain: 0.115,
          ratios: scale.modalRatios,
          pan: -0.32,
          strikeFreq: 3100,
          strikeGain: 0.42,
          sends: { dry: 0.46, chamber: 0.56, cathedral: 0.98, delay: 0.5 },
        })
        playModalChime(ctx, route, this.whiteNoiseBuffer, {
          freq: scale.chord[2] * 2 > 2200 ? scale.chord[2] : scale.chord[2] * 2,
          startTime: clapT + 0.008,
          decaySec: 1.25,
          gain: 0.095,
          ratios: scale.modalRatios,
          pan: 0.32,
          strikeFreq: 3400,
          strikeGain: 0.36,
          sends: { dry: 0.46, chamber: 0.56, cathedral: 0.98, delay: 0.52 },
        })

        // 1.16s: Razor-clean magnetic portal closure seal
        const sealT = now + 1.16
        const seal = ctx.createOscillator()
        const sEnv = ctx.createGain()
        seal.type = 'sine'
        seal.frequency.setValueAtTime(152, sealT)
        seal.frequency.exponentialRampToValueAtTime(52, sealT + 0.14)
        sEnv.gain.setValueAtTime(0.0001, sealT)
        sEnv.gain.linearRampToValueAtTime(0.24, sealT + 0.003)
        sEnv.gain.exponentialRampToValueAtTime(0.0001, sealT + 0.26)
        seal.connect(sEnv)
        route(sEnv, 0, { dry: 0.92, chamber: 0.62, cathedral: 0.32, delay: 0 })
        seal.start(sealT)
        seal.stop(sealT + 0.3)

        spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
          startTime: sealT,
          duration: 0.0046,
          filterType: 'bandpass',
          freqStart: 3100,
          freqEnd: 2200,
          q: 3.6,
          peakGain: 0.1,
          attack: 0.0005,
          panStart: 0,
          sends: { dry: 0.9, chamber: 0.85, cathedral: 0.18, delay: 0.12 },
        })
        break
      }
    }
  }

  /**
   * 6 Sculpted Material Soul Resonances — thinned cleanly in low-mids so they float
   * gracefully like signature acoustic fragrance atop each transition climax.
   */
  private scheduleMaterialSoul(
    ctx: AudioContext,
    route: VoiceRouter,
    styleId: StyleId,
    startTime: number,
  ): void {
    if (!this.whiteNoiseBuffer || !this.brownNoiseBuffer) return
    const now = startTime
    const scale = STYLE_SCALES[styleId]

    switch (styleId) {
      case 'celadon': {
        this.celadonPitchToggle = !this.celadonPitchToggle
        const root = this.celadonPitchToggle ? 293.66 : 440.0
        playModalChime(ctx, route, this.whiteNoiseBuffer, {
          freq: root,
          startTime: now,
          decaySec: 2.85,
          gain: 0.165,
          ratios: scale.modalRatios,
          pan: -0.08,
          strikeFreq: 1850,
          strikeGain: 0.3,
          sends: { dry: 0.42, chamber: 0.42, cathedral: 0.96, delay: 0.24 },
        })
        spawnDopplerNoise(ctx, route, this.brownNoiseBuffer, {
          startTime: now + 0.04,
          duration: 0.56,
          filterType: 'bandpass',
          freqStart: 780,
          freqEnd: 1450,
          q: 1.5,
          peakGain: 0.036,
          attack: 0.16,
          panStart: 0.16,
          sends: { dry: 0.3, chamber: 0.3, cathedral: 0.82, delay: 0 },
        })
        break
      }

      case 'mercury': {
        // Cool liquid-titanium FM modal shimmer + 3 crystalline liquid droplets (clean low-mid carve)
        playModalChime(ctx, route, this.whiteNoiseBuffer, {
          freq: 220.0,
          startTime: now,
          decaySec: 1.85,
          gain: 0.135,
          ratios: scale.modalRatios,
          pan: -0.14,
          strikeFreq: 1600,
          strikeGain: 0.22,
          fmDepth: 155,
          sends: { dry: 0.5, chamber: 0.45, cathedral: 0.88, delay: 0.22 },
        })
        const sub = ctx.createOscillator()
        const sEnv = ctx.createGain()
        sub.type = 'sine'
        sub.frequency.setValueAtTime(55.0, now)
        sEnv.gain.setValueAtTime(0.0001, now)
        sEnv.gain.linearRampToValueAtTime(0.14, now + 0.28)
        sEnv.gain.exponentialRampToValueAtTime(0.0001, now + 1.85)
        sub.connect(sEnv)
        route(sEnv, 0, { dry: 0.72, chamber: 0.2, cathedral: 0.48, delay: 0 })
        sub.start(now)
        sub.stop(now + 1.92)

        const drops: Array<[number, number, number]> = [
          [0.2, 1046.5, -0.52],
          [0.44, 1318.51, 0.48],
          [0.7, 1174.66, -0.22],
        ]
        for (const [off, freq, pan] of drops) {
          const dt = now + off + Math.max(0, this.jitter(10))
          const o = ctx.createOscillator()
          const e = ctx.createGain()
          o.type = 'sine'
          o.frequency.setValueAtTime(freq * 0.94, dt)
          o.frequency.exponentialRampToValueAtTime(freq * 1.04, dt + 0.08)
          e.gain.setValueAtTime(0.0001, dt)
          e.gain.linearRampToValueAtTime(0.048, dt + 0.006)
          e.gain.exponentialRampToValueAtTime(0.0001, dt + 0.24)
          o.connect(e)
          route(e, pan, { dry: 0.44, chamber: 0.52, cathedral: 0.72, delay: 0.38 })
          o.start(dt)
          o.stop(dt + 0.28)
        }
        break
      }

      case 'telemetry': {
        // Warm C-Dorian quartal analog synth halo + crisp telemetry micro-grains
        const lp = ctx.createBiquadFilter()
        lp.type = 'bandpass'
        lp.Q.value = 0.85
        lp.frequency.setValueAtTime(640, now)
        lp.frequency.exponentialRampToValueAtTime(1480, now + 0.42)
        lp.frequency.exponentialRampToValueAtTime(580, now + 1.8)
        route(lp, 0, { dry: 0.5, chamber: 0.35, cathedral: 0.84, delay: 0.22 })

        const pans = [-0.36, 0.34, -0.18, 0.26]
        scale.chord.forEach((freq, idx) => {
          const osc = ctx.createOscillator()
          const env = ctx.createGain()
          const pan = ctx.createStereoPanner()
          osc.type = 'triangle'
          osc.frequency.setValueAtTime(freq, now)
          osc.detune.value = (idx % 2 === 0 ? -1 : 1) * 3.5
          pan.pan.value = pans[idx] ?? 0
          env.gain.setValueAtTime(0.0001, now)
          env.gain.linearRampToValueAtTime(0.085 - idx * 0.012, now + 0.24)
          env.gain.exponentialRampToValueAtTime(0.0001, now + 1.85)
          osc.connect(env)
          env.connect(pan)
          pan.connect(lp)
          osc.start(now)
          osc.stop(now + 1.92)
        })

        for (let i = 0; i < 6; i++) {
          const gt = now + 0.08 + i * 0.14 + Math.max(0, this.jitter(10))
          spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
            startTime: gt,
            duration: 0.012,
            filterType: 'bandpass',
            freqStart: 2500 + i * 380,
            freqEnd: 2200 + i * 320,
            q: 8.0,
            peakGain: 0.048,
            attack: 0.0012,
            panStart: (i % 2 === 0 ? -1 : 1) * (0.28 + (i % 3) * 0.14),
            sends: { dry: 0.54, chamber: 0.58, cathedral: 0.42, delay: 0.42 },
          })
        }
        break
      }

      case 'prism': {
        // D-Lydian singing crystal glass bowls with shimmering vibrato & luminous cathedral tail
        const glassNotes: Array<[number, number, number, number]> = [
          [293.66, 0.02, -0.54, 0.082],
          [440.0, 0.09, -0.22, 0.074],
          [659.25, 0.16, 0.2, 0.064],
          [830.61, 0.24, 0.48, 0.056],
          [1108.73, 0.33, 0.62, 0.04],
        ]
        for (const [freq, off, pan, gain] of glassNotes) {
          const st = now + off + Math.max(0, this.jitter(10))
          const osc = ctx.createOscillator()
          const over = ctx.createOscillator()
          const oGain = ctx.createGain()
          const vib = ctx.createOscillator()
          const vDepth = ctx.createGain()
          const env = ctx.createGain()

          osc.type = 'sine'
          over.type = 'sine'
          osc.frequency.setValueAtTime(freq, st)
          over.frequency.setValueAtTime(freq * 2.002, st)
          oGain.gain.value = 0.15

          vib.type = 'sine'
          vib.frequency.value = 4.4
          vDepth.gain.value = freq * 0.0028
          vib.connect(vDepth)
          vDepth.connect(osc.frequency)

          env.gain.setValueAtTime(0.0001, st)
          env.gain.linearRampToValueAtTime(gain, st + 0.34)
          env.gain.exponentialRampToValueAtTime(0.0001, st + 2.75)

          osc.connect(env)
          over.connect(oGain)
          oGain.connect(env)
          route(env, pan, { dry: 0.3, chamber: 0.22, cathedral: 1.0, delay: 0.52 })

          osc.start(st)
          over.start(st)
          vib.start(st)
          osc.stop(st + 2.85)
          over.stop(st + 2.85)
          vib.stop(st + 2.85)
        }
        break
      }

      case 'magma': {
        // Geothermal F#1 sub-fifth warmth + crisp volcanic basalt ember crackles
        const sub = ctx.createOscillator()
        const fifth = ctx.createOscillator()
        const fGain = ctx.createGain()
        const env = ctx.createGain()
        sub.type = 'sine'
        fifth.type = 'triangle'
        sub.frequency.setValueAtTime(46.25, now)
        sub.frequency.exponentialRampToValueAtTime(41.5, now + 1.95)
        fifth.frequency.setValueAtTime(69.3, now)
        fGain.gain.value = 0.24

        env.gain.setValueAtTime(0.0001, now)
        env.gain.linearRampToValueAtTime(0.22, now + 0.24)
        env.gain.exponentialRampToValueAtTime(0.0001, now + 2.05)

        sub.connect(env)
        fifth.connect(fGain)
        fGain.connect(env)
        route(env, 0, { dry: 0.78, chamber: 0.25, cathedral: 0.52, delay: 0 })
        sub.start(now)
        fifth.start(now)
        sub.stop(now + 2.15)
        fifth.stop(now + 2.15)

        for (let i = 0; i < 9; i++) {
          const ct = now + 0.08 + Math.random() * 1.2
          spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
            startTime: ct,
            duration: 0.0028 + Math.random() * 0.0024,
            filterType: 'bandpass',
            freqStart: 2900 + Math.random() * 2600,
            freqEnd: 2300 + Math.random() * 1500,
            q: 2.6,
            peakGain: 0.055 + Math.pow(Math.random(), 1.5) * 0.09,
            attack: 0.0005,
            panStart: (Math.random() * 2 - 1) * 0.64,
            sends: { dry: 0.85, chamber: 0.62, cathedral: 0.18, delay: 0 },
          })
        }
        break
      }

      case 'chimera': {
        // Hybrid symphonic signature: warm modal chime + crystalline Lydian-dominant shimmer
        playModalChime(ctx, route, this.whiteNoiseBuffer, {
          freq: 293.66,
          startTime: now,
          decaySec: 2.1,
          gain: 0.115,
          ratios: scale.modalRatios,
          pan: -0.22,
          strikeGain: 0.2,
          sends: { dry: 0.42, chamber: 0.36, cathedral: 0.94, delay: 0.34 },
        })
        for (const [freq, off, pan] of [
          [739.99, 0.14, 0.44],
          [830.61, 0.24, -0.46],
          [1046.5, 0.34, 0.28],
        ] as const) {
          const st = now + off
          const osc = ctx.createOscillator()
          const env = ctx.createGain()
          osc.type = 'sine'
          osc.frequency.setValueAtTime(freq, st)
          env.gain.setValueAtTime(0.0001, st)
          env.gain.linearRampToValueAtTime(0.058, st + 0.22)
          env.gain.exponentialRampToValueAtTime(0.0001, st + 2.15)
          osc.connect(env)
          route(env, pan, { dry: 0.34, chamber: 0.25, cathedral: 0.94, delay: 0.48 })
          osc.start(st)
          osc.stop(st + 2.25)
        }
        break
      }
    }
  }

  /**
   * Mode-Synchronized Chimera Shuffle Soundscape:
   * Uses Karplus-Strong physical plucked harp notes in Chimera's Lydian-Dominant scale
   * layered with a brisk, mode-matched kinetic micro-choreography!
   */
  public playShuffle(mode: TransitionMode = 'orbital'): void {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx || !this.whiteNoiseBuffer || !this.brownNoiseBuffer) return

    const now = ctx.currentTime + 0.012
    const route = this.allocateTransitionBus(ctx)
    const scale = STYLE_SCALES.chimera
    this.applySidechainDuck(now, mode, true)

    // 1. Compact mode-matched kinetic micro-foley
    if (mode === 'singularity') {
      playReverseSwell(ctx, route, this.brownNoiseBuffer, {
        startTime: now,
        durationSec: 0.48,
        freqStart: 1550,
        freqEnd: 95,
        q: 1.9,
        peakGain: 0.135,
        panStart: -0.56,
        panEnd: 0.0,
        sends: { dry: 0.62, chamber: 0.42, cathedral: 0.56, delay: 0 },
      })
      playCinemaSubDrop(ctx, route, this.brownNoiseBuffer, {
        startTime: now + 0.6,
        startHz: 112,
        endHz: 38,
        dropSec: 0.24,
        tailSec: 0.44,
        gain: 0.24,
        airGain: 0.48,
      })
    } else if (mode === 'constellation') {
      spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
        startTime: now + 0.36,
        duration: 0.44,
        filterType: 'bandpass',
        freqStart: 2000,
        freqEnd: 3500,
        q: 6.5,
        peakGain: 0.044,
        attack: 0.08,
        panStart: -0.62,
        panEnd: 0.62,
        sends: { dry: 0.34, chamber: 0.26, cathedral: 0.88, delay: 0.46 },
      })
    } else if (mode === 'rift_fold') {
      for (const side of [-1, 1]) {
        spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
          startTime: now,
          duration: 0.34,
          filterType: 'bandpass',
          freqStart: 2900,
          freqEnd: 1650,
          q: 5.5,
          peakGain: 0.042,
          attack: 0.02,
          panStart: 0.0,
          panEnd: side * 0.58,
          sends: { dry: 0.48, chamber: 0.52, cathedral: 0.72, delay: 0.28 },
        })
      }
      playModalChime(ctx, route, this.whiteNoiseBuffer, {
        freq: scale.chord[0] * 2,
        startTime: now + 0.52,
        decaySec: 0.95,
        gain: 0.088,
        ratios: scale.modalRatios,
        pan: 0,
        strikeGain: 0.34,
        sends: { dry: 0.48, chamber: 0.56, cathedral: 0.88, delay: 0.44 },
      })
    } else if (mode === 'cascade') {
      spawnDopplerNoise(ctx, route, this.brownNoiseBuffer, {
        startTime: now,
        duration: 0.46,
        filterType: 'bandpass',
        freqStart: 1450,
        freqEnd: 480,
        q: 1.4,
        peakGain: 0.068,
        attack: 0.1,
        panStart: -0.38,
        panEnd: 0.38,
        sends: { dry: 0.38, chamber: 0.3, cathedral: 0.84, delay: 0.18 },
      })
      spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
        startTime: now + 0.54,
        duration: 0.56,
        filterType: 'bandpass',
        freqStart: 240,
        freqEnd: 2400,
        q: 1.8,
        peakGain: 0.062,
        attack: 0.12,
        panStart: 0,
        sends: { dry: 0.38, chamber: 0.3, cathedral: 0.88, delay: 0.24 },
      })
    } else {
      spawnDopplerNoise(ctx, route, this.brownNoiseBuffer, {
        startTime: now,
        duration: 0.42,
        filterType: 'bandpass',
        freqStart: 300,
        freqEnd: 1240,
        q: 1.6,
        peakGain: 0.095,
        attack: 0.1,
        panStart: -0.48,
        panEnd: 0.48,
        sends: { dry: 0.52, chamber: 0.45, cathedral: 0.74, delay: 0.16 },
      })
    }

    // 2. 7 Karplus-Strong physical crystal harp plucks in Chimera's Lydian-Dominant scale
    const harpPool = [...scale.mid, ...scale.high]
    let cursor = mode === 'singularity' ? 0.58 : 0.02
    for (let i = 0; i < 7; i++) {
      cursor += i === 0 ? 0 : 0.048 + Math.random() * 0.042
      const t = now + cursor
      const freq = harpPool[Math.floor(Math.random() * harpPool.length)]
      const pan = (i % 2 === 0 ? -1 : 1) * (0.2 + Math.random() * 0.44)
      playPluckedString(ctx, route, {
        freq,
        startTime: t,
        durationSec: 0.92,
        gain: 0.085 - i * 0.004,
        brightness: scale.stringBrightness + 0.08,
        pan,
        sends: { dry: 0.42, chamber: 0.36, cathedral: 0.84, delay: 0.52 },
      })
    }
  }

  /**
   * Optical prime-lens mechanical focus-ring ratchet micro-tick (700Hz -> 1400Hz into chamberBus).
   */
  public playBloomTick(bloomRatio: number): void {
    if (!this.enabled) return
    const nowMs = performance.now()
    if (nowMs - this.lastTickTime < 44) return
    this.lastTickTime = nowMs

    const ctx = this.ensureContext()
    if (!ctx || !this.whiteNoiseBuffer) return

    const now = ctx.currentTime
    const route = this.createDirectRouter(ctx)
    const clamped = Math.max(0, Math.min(1, bloomRatio))
    const centerFreq = 700 + clamped * 700
    const pan = (clamped - 0.5) * 0.35

    spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
      startTime: now,
      duration: 0.0085,
      filterType: 'bandpass',
      freqStart: centerFreq,
      freqEnd: centerFreq * 0.88,
      q: 4.5,
      peakGain: 0.052,
      attack: 0.001,
      panStart: pan,
      sends: { dry: 0.88, chamber: 0.42, cathedral: 0.04, delay: 0 },
    })

    const body = ctx.createOscillator()
    const bEnv = ctx.createGain()
    body.type = 'sine'
    body.frequency.setValueAtTime(220 + clamped * 70, now)
    body.frequency.exponentialRampToValueAtTime(115, now + 0.008)
    bEnv.gain.setValueAtTime(0.0001, now)
    bEnv.gain.linearRampToValueAtTime(0.034, now + 0.0012)
    bEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.009)
    body.connect(bEnv)
    route(bEnv, pan, { dry: 0.9, chamber: 0.32, cathedral: 0, delay: 0 })
    body.start(now)
    body.stop(now + 0.012)
  }

  /**
   * Whisper-quiet 7ms damped frosted-glass micro-touch into chamberBus.
   */
  public playUiHover(): void {
    if (!this.enabled) return
    const nowMs = performance.now()
    if (nowMs - this.lastHoverTime < 68) return
    this.lastHoverTime = nowMs

    const ctx = this.ensureContext()
    if (!ctx || !this.whiteNoiseBuffer) return

    const now = ctx.currentTime
    const route = this.createDirectRouter(ctx)
    const pan = (Math.random() * 2 - 1) * 0.18

    spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
      startTime: now,
      duration: 0.0068,
      filterType: 'bandpass',
      freqStart: 1620,
      freqEnd: 1420,
      q: 2.6,
      peakGain: 0.028,
      attack: 0.001,
      panStart: pan,
      sends: { dry: 0.86, chamber: 0.32, cathedral: 0.03, delay: 0 },
    })

    const tap = ctx.createOscillator()
    const env = ctx.createGain()
    tap.type = 'sine'
    tap.frequency.setValueAtTime(900, now)
    env.gain.setValueAtTime(0.0001, now)
    env.gain.linearRampToValueAtTime(0.011, now + 0.0008)
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.0055)
    tap.connect(env)
    route(env, pan, { dry: 0.9, chamber: 0.25, cathedral: 0, delay: 0 })
    tap.start(now)
    tap.stop(now + 0.008)
  }

  /**
   * Luxury watch-crown / Leica tactile damped "thock" click routed through chamberBus.
   */
  public playUiClick(accent = false): void {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx || !this.whiteNoiseBuffer) return

    const now = ctx.currentTime
    const route = this.createDirectRouter(ctx)

    const body = ctx.createOscillator()
    const bodyEnv = ctx.createGain()
    body.type = 'sine'
    body.frequency.setValueAtTime(accent ? 196 : 178, now)
    body.frequency.exponentialRampToValueAtTime(94, now + 0.014)
    bodyEnv.gain.setValueAtTime(0.0001, now)
    bodyEnv.gain.linearRampToValueAtTime(accent ? 0.15 : 0.12, now + 0.0015)
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.016)
    body.connect(bodyEnv)
    route(bodyEnv, 0, { dry: 0.92, chamber: 0.45, cathedral: 0.04, delay: 0 })
    body.start(now)
    body.stop(now + 0.02)

    spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
      startTime: now,
      duration: 0.0044,
      filterType: 'bandpass',
      freqStart: 2450,
      freqEnd: 2050,
      q: 2.2,
      peakGain: accent ? 0.072 : 0.056,
      attack: 0.0005,
      panStart: 0,
      sends: { dry: 0.9, chamber: 0.48, cathedral: 0.04, delay: 0 },
    })

    if (accent) {
      const glint = ctx.createOscillator()
      const gEnv = ctx.createGain()
      glint.type = 'sine'
      glint.frequency.setValueAtTime(pickScaleNote(STYLE_SCALES[this.currentStyle].high, 2), now + 0.008)
      gEnv.gain.setValueAtTime(0.0001, now + 0.008)
      gEnv.gain.linearRampToValueAtTime(0.026, now + 0.014)
      gEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.16)
      glint.connect(gEnv)
      route(gEnv, 0.12, { dry: 0.45, chamber: 0.52, cathedral: 0.45, delay: 0.2 })
      glint.start(now + 0.008)
      glint.stop(now + 0.18)
    }
  }

  /**
   * Realistic dual-curtain mechanical focal-plane camera shutter with crisp chamber reflection.
   */
  public playShutter(): void {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx || !this.whiteNoiseBuffer) return

    const now = ctx.currentTime
    const route = this.createDirectRouter(ctx)

    // Front curtain slap (0ms)
    spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
      startTime: now,
      duration: 0.016,
      filterType: 'bandpass',
      freqStart: 2650,
      freqEnd: 1200,
      q: 1.5,
      peakGain: 0.145,
      attack: 0.001,
      panStart: -0.08,
      sends: { dry: 0.88, chamber: 0.62, cathedral: 0.14, delay: 0 },
    })

    const mirrorThud = ctx.createOscillator()
    const mEnv = ctx.createGain()
    mirrorThud.type = 'sine'
    mirrorThud.frequency.setValueAtTime(160, now)
    mirrorThud.frequency.exponentialRampToValueAtTime(64, now + 0.024)
    mEnv.gain.setValueAtTime(0.0001, now)
    mEnv.gain.linearRampToValueAtTime(0.16, now + 0.002)
    mEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.032)
    mirrorThud.connect(mEnv)
    route(mEnv, 0, { dry: 0.9, chamber: 0.45, cathedral: 0.08, delay: 0 })
    mirrorThud.start(now)
    mirrorThud.stop(now + 0.036)

    // Rear curtain crisp return (36ms)
    spawnDopplerNoise(ctx, route, this.whiteNoiseBuffer, {
      startTime: now + 0.036,
      duration: 0.013,
      filterType: 'bandpass',
      freqStart: 3250,
      freqEnd: 1850,
      q: 1.9,
      peakGain: 0.115,
      attack: 0.0008,
      panStart: 0.08,
      sends: { dry: 0.86, chamber: 0.58, cathedral: 0.12, delay: 0 },
    })
  }

  public dispose(): void {
    this.enabled = false
    if (this.activeTransitionBus) {
      this.disconnectTransitionBus(this.activeTransitionBus)
      this.activeTransitionBus = null
    }
    for (const bus of this.retiringBuses) {
      this.disconnectTransitionBus(bus)
    }
    this.retiringBuses.clear()

    if (this.ambientBed) {
      try {
        for (const osc of this.ambientBed.oscs) osc.stop()
        for (const lfo of this.ambientBed.lfos) lfo.stop()
        this.ambientBed.airSource.stop()
      } catch {
        // Ignore nodes already stopped
      }
      this.ambientBed = null
    }
    if (this.ctx) {
      void this.ctx.close()
      this.ctx = null
    }
    this.dryBus = null
    this.chamberSend = null
    this.cathedralSend = null
    this.delaySend = null
    this.masterGain = null
    this.whiteNoiseBuffer = null
    this.brownNoiseBuffer = null
  }
}
