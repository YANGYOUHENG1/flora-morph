import type { StyleId } from '../../types/flora'

export interface SpatialSends {
  dry: number
  chamber: number
  cathedral: number
  delay?: number
}

export type VoiceRouter = (
  source: AudioNode,
  pan: number,
  sends: SpatialSends,
) => StereoPannerNode | null

export interface StyleScale {
  rootHz: number
  bass: readonly number[]
  mid: readonly number[]
  high: readonly number[]
  chord: readonly number[]
  modalRatios: readonly [number, number, number]
  stringBrightness: number
}

/**
 * Unified Harmonic Scale Tables across all 6 visual dimensions.
 * Every pitched transition motif (constellation harp, laser apex lock, cascade chimes,
 * orbital glints, rift mirror clap) dynamically samples from the target style's scale
 * so all 8 transitions × 6 styles (48 combinations) stay 100% harmonically unified.
 */
export const STYLE_SCALES: Record<StyleId, StyleScale> = {
  // 01 CELADON — D Major Oriental Pentatonic (D / E / F# / A / B)
  celadon: {
    rootHz: 73.42,
    bass: [73.42, 110.0, 146.83],
    mid: [293.66, 329.63, 369.99, 440.0, 493.88],
    high: [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98],
    chord: [293.66, 440.0, 587.33, 739.99],
    modalRatios: [1.0, 2.756, 5.404], // Porcelain / jade chime
    stringBrightness: 0.48,
  },
  // 02 MERCURY — A Phrygian Cool Metallic (A / Bb / C / D / E / G)
  mercury: {
    rootHz: 55.0,
    bass: [55.0, 82.41, 110.0],
    mid: [220.0, 233.08, 261.63, 293.66, 329.63, 392.0],
    high: [440.0, 466.16, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5],
    chord: [220.0, 329.63, 466.16, 659.25],
    modalRatios: [1.0, 1.414, 2.92], // Titanium-chrome bell
    stringBrightness: 0.62,
  },
  // 03 TELEMETRY — C Dorian Quartal Precision (C / D / F / G / A / Bb)
  telemetry: {
    rootHz: 65.41,
    bass: [65.41, 98.0, 130.81],
    mid: [261.63, 293.66, 349.23, 392.0, 440.0, 466.16],
    high: [523.25, 587.33, 698.46, 783.99, 880.0, 932.33, 1046.5, 1396.91],
    chord: [261.63, 349.23, 466.16, 587.33],
    modalRatios: [1.0, 2.0, 3.01], // Analytical harmonic resonator
    stringBrightness: 0.66,
  },
  // 04 PRISM — D Lydian Dreamy Aurora (D / E / F# / G# / A / B / C#)
  prism: {
    rootHz: 73.42,
    bass: [73.42, 110.0, 146.83],
    mid: [293.66, 329.63, 369.99, 415.3, 440.0, 493.88, 554.37],
    high: [587.33, 659.25, 739.99, 830.61, 880.0, 987.77, 1108.73, 1479.98],
    chord: [293.66, 440.0, 659.25, 830.61],
    modalRatios: [1.0, 2.002, 3.81], // Optical crystal glass
    stringBrightness: 0.58,
  },
  // 05 MAGMA — F# Dark Fifth / Locrian Heavy (F# / G / A / B / C# / E)
  magma: {
    rootHz: 46.25,
    bass: [46.25, 69.3, 92.5],
    mid: [185.0, 196.0, 220.0, 246.94, 277.18, 329.63],
    high: [369.99, 392.0, 440.0, 493.88, 554.37, 659.25, 739.99, 987.77],
    chord: [185.0, 277.18, 369.99, 440.0],
    modalRatios: [1.0, 1.503, 2.63], // Obsidian bronze & basalt
    stringBrightness: 0.38,
  },
  // 06 CHIMERA — D Lydian Dominant Symphonic (D / E / F# / G# / A / C)
  chimera: {
    rootHz: 73.42,
    bass: [73.42, 110.0, 146.83],
    mid: [293.66, 329.63, 369.99, 415.3, 440.0, 523.25],
    high: [587.33, 659.25, 739.99, 830.61, 880.0, 1046.5, 1174.66, 1479.98],
    chord: [293.66, 440.0, 523.25, 830.61],
    modalRatios: [1.0, 2.004, 3.38], // Symphonic hybrid resonance
    stringBrightness: 0.56,
  },
}

export function pickScaleNote(notes: readonly number[], index: number, octaveMul = 1): number {
  const safeIdx = ((index % notes.length) + notes.length) % notes.length
  return notes[safeIdx] * octaveMul
}

/**
 * Generates a tight, crisp 0.65s stereo architectural gallery chamber Impulse Response
 * with dense early reflections (0-28ms) for razor-clear mechanical detents, print ticks & taps.
 */
export function createChamberImpulseBuffer(ctx: AudioContext, durationSec = 0.65): AudioBuffer {
  const sr = ctx.sampleRate
  const length = Math.max(1, Math.floor(sr * durationSec))
  const buffer = ctx.createBuffer(2, length, sr)

  const tapsL: Array<[number, number]> = [
    [0.003, 0.42],
    [0.007, -0.32],
    [0.011, 0.28],
    [0.016, -0.22],
    [0.021, 0.18],
    [0.027, -0.14],
  ]
  const tapsR: Array<[number, number]> = [
    [0.004, -0.4],
    [0.008, 0.3],
    [0.013, -0.25],
    [0.018, 0.2],
    [0.023, -0.16],
    [0.029, 0.13],
  ]

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch)
    for (const [sec, amp] of ch === 0 ? tapsL : tapsR) {
      const idx = Math.floor(sec * sr)
      if (idx < length) data[idx] += amp
    }

    let lp = 0
    const tailStart = Math.floor(0.012 * sr)
    for (let i = tailStart; i < length; i++) {
      const tNorm = (i - tailStart) / Math.max(1, length - tailStart)
      const fadeIn = Math.min(1, (i - tailStart) / (0.016 * sr))
      const decay = Math.pow(1 - tNorm, 3.2)
      const white = Math.random() * 2 - 1
      const alpha = 0.56 - tNorm * 0.32
      lp += alpha * (white - lp)
      data[i] += lp * fadeIn * decay * 0.32
    }
  }
  return buffer
}

/**
 * Generates a vast, velvety 3.4s stereo dark-hall Cathedral Impulse Response
 * with progressive high-frequency darkening for cosmic depth without metallic fizz.
 */
export function createCathedralImpulseBuffer(ctx: AudioContext, durationSec = 3.4): AudioBuffer {
  const sr = ctx.sampleRate
  const length = Math.max(1, Math.floor(sr * durationSec))
  const buffer = ctx.createBuffer(2, length, sr)

  const earlyL: Array<[number, number]> = [
    [0.011, 0.34],
    [0.019, -0.27],
    [0.029, 0.22],
    [0.041, -0.17],
    [0.054, 0.14],
    [0.066, -0.11],
  ]
  const earlyR: Array<[number, number]> = [
    [0.014, -0.32],
    [0.023, 0.25],
    [0.034, -0.2],
    [0.046, 0.16],
    [0.059, -0.13],
    [0.071, 0.1],
  ]

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch)
    for (const [sec, amp] of ch === 0 ? earlyL : earlyR) {
      const idx = Math.floor(sec * sr)
      if (idx < length) data[idx] += amp
    }

    let lp1 = 0
    let lp2 = 0
    const tailStart = Math.floor(0.028 * sr)
    for (let i = tailStart; i < length; i++) {
      const tNorm = (i - tailStart) / Math.max(1, length - tailStart)
      const fadeIn = Math.min(1, (i - tailStart) / (0.055 * sr))
      const decay = Math.pow(1 - tNorm, 2.65)
      const white = Math.random() * 2 - 1

      // Dual-pole progressive HF damping keeps long tails dark, lush & cosmic
      const alpha = 0.36 - tNorm * 0.3
      lp1 += alpha * (white - lp1)
      lp2 += (alpha * 0.85) * (lp1 - lp2)

      data[i] += lp2 * fadeIn * decay * 0.46
    }
  }
  return buffer
}

export function createWhiteNoiseBuffer(ctx: AudioContext, durationSec = 2.0): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec))
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1
  }
  return buffer
}

export function createBrownNoiseBuffer(ctx: AudioContext, durationSec = 4.0): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec))
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  let acc = 0
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1
    acc = (acc + 0.032 * white) / 1.032
    data[i] = Math.max(-1, Math.min(1, acc * 3.5))
  }
  return buffer
}

export function createWarmthCurve(samples = 1024, drive = 1.42): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(new ArrayBuffer(samples * 4))
  const norm = Math.tanh(drive)
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1
    curve[i] = Math.tanh(x * drive) / norm
  }
  return curve
}

/**
 * Physical Primitive #1 — Karplus-Strong Plucked String Synthesizer.
 * Runs a true damped delay-line waveguide algorithm into a short offline AudioBuffer
 * to produce organic concert-harp, guzheng, or crystalline string plucks (zero sterile sine beep).
 */
export function playPluckedString(
  ctx: AudioContext,
  route: VoiceRouter,
  opts: {
    freq: number
    startTime: number
    durationSec?: number
    gain: number
    brightness?: number // 0.25 (velvet harp) .. 0.78 (crystal string)
    pan: number
    sends: SpatialSends
  },
): void {
  const sr = ctx.sampleRate
  const freq = Math.max(65, Math.min(3600, opts.freq))
  const durationSec = Math.max(0.35, Math.min(1.65, opts.durationSec ?? 1.05))
  const brightness = Math.max(0.18, Math.min(0.84, opts.brightness ?? 0.52))
  const length = Math.floor(sr * durationSec)
  const period = Math.max(8, Math.round(sr / freq))

  const buffer = ctx.createBuffer(1, length, sr)
  const out = buffer.getChannelData(0)

  // Warm filtered pluck excitation burst (removes harsh white-noise click at onset)
  let seedLp = 0
  const seedAlpha = 0.28 + brightness * 0.58
  for (let i = 0; i < period && i < length; i++) {
    const white = Math.random() * 2 - 1
    seedLp += seedAlpha * (white - seedLp)
    const shape = Math.sin((i / period) * Math.PI)
    out[i] = seedLp * (0.45 + 0.55 * shape)
  }

  // Remove DC bias from initial excitation so string never drifts
  let dc = 0
  for (let i = 0; i < period && i < length; i++) dc += out[i]
  dc /= period
  for (let i = 0; i < period && i < length; i++) out[i] -= dc

  // True Karplus-Strong damped lowpass feedback waveguide
  const decayPerPeriod = Math.max(0.96, Math.min(0.9985, Math.pow(0.0018, period / (sr * durationSec))))
  const wA = 0.5 + (brightness - 0.5) * 0.42
  const wB = 1 - wA
  let prev = out[period - 1] ?? 0
  for (let i = period; i < length; i++) {
    const curr = out[i - period]
    const filtered = (wA * curr + wB * prev) * decayPerPeriod
    out[i] = filtered
    prev = curr
  }

  // Gentle 2ms onset & 45ms tail fade for click-free playback
  const onsetSamples = Math.min(length, Math.floor(0.0025 * sr))
  for (let i = 0; i < onsetSamples; i++) {
    out[i] *= i / onsetSamples
  }
  const fadeSamples = Math.min(length, Math.floor(0.045 * sr))
  for (let i = 0; i < fadeSamples; i++) {
    out[length - 1 - i] *= i / fadeSamples
  }

  const src = ctx.createBufferSource()
  src.buffer = buffer
  const env = ctx.createGain()
  env.gain.setValueAtTime(Math.max(0.0001, opts.gain), opts.startTime)

  src.connect(env)
  route(env, opts.pan, opts.sends)
  src.start(opts.startTime)
  src.stop(opts.startTime + durationSec + 0.03)
}

/**
 * Physical Primitive #2 — Inharmonic Modal Metal / Ceramic / Glass Bell Synthesizer.
 * Stacks 3 physically tuned inharmonic partials with natural acoustic beating pairs +
 * brief bandpass striker impact transient routed into the chamber space.
 */
export function playModalChime(
  ctx: AudioContext,
  route: VoiceRouter,
  whiteNoise: AudioBuffer,
  opts: {
    freq: number
    startTime: number
    decaySec: number
    gain: number
    ratios: readonly [number, number, number]
    pan: number
    sends: SpatialSends
    strikeFreq?: number
    strikeGain?: number
    fmDepth?: number
  },
): void {
  const t = opts.startTime
  const partialGains = [1.0, 0.36, 0.14]
  const partialDecays = [1.0, 0.64, 0.38]

  // Crisp physical striker micro-transient into tight chamber space
  if ((opts.strikeGain ?? 0.32) > 0.01) {
    spawnDopplerNoise(ctx, route, whiteNoise, {
      startTime: t,
      duration: 0.009,
      filterType: 'bandpass',
      freqStart: opts.strikeFreq ?? Math.min(4200, opts.freq * 2.8),
      freqEnd: (opts.strikeFreq ?? Math.min(4200, opts.freq * 2.8)) * 0.85,
      q: 2.8,
      peakGain: opts.gain * (opts.strikeGain ?? 0.32),
      attack: 0.001,
      panStart: opts.pan,
      sends: {
        dry: opts.sends.dry * 0.85,
        chamber: Math.max(0.45, opts.sends.chamber),
        cathedral: opts.sends.cathedral * 0.25,
        delay: 0,
      },
    })
  }

  for (let p = 0; p < 3; p++) {
    const pFreq = opts.freq * opts.ratios[p]
    if (pFreq > 8800) continue
    const pDecay = Math.max(0.14, opts.decaySec * partialDecays[p])
    const pGain = opts.gain * partialGains[p]
    const beatHz = 0.65 + p * 0.42

    for (const sign of [-1, 1]) {
      const osc = ctx.createOscillator()
      const env = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(pFreq + sign * beatHz * 0.5, t)

      // Optional brief FM shimmer on the fundamental for liquid metallic sheen
      if (p === 0 && sign === 1 && (opts.fmDepth ?? 0) > 1) {
        const mod = ctx.createOscillator()
        const mGain = ctx.createGain()
        mod.type = 'sine'
        mod.frequency.setValueAtTime(pFreq * opts.ratios[1], t)
        mGain.gain.setValueAtTime(opts.fmDepth ?? 0, t)
        mGain.gain.exponentialRampToValueAtTime(1.0, t + Math.min(0.65, pDecay * 0.5))
        mod.connect(mGain)
        mGain.connect(osc.frequency)
        mod.start(t)
        mod.stop(t + pDecay + 0.05)
      }

      env.gain.setValueAtTime(0.0001, t)
      env.gain.linearRampToValueAtTime(Math.max(0.0002, pGain * 0.5), t + 0.005 + p * 0.002)
      env.gain.exponentialRampToValueAtTime(0.0001, t + pDecay)

      osc.connect(env)
      route(env, opts.pan + sign * 0.09, {
        dry: opts.sends.dry,
        chamber: opts.sends.chamber,
        cathedral: opts.sends.cathedral,
        delay: (opts.sends.delay ?? 0) * (p === 0 ? 0.65 : 1.0),
      })
      osc.start(t)
      osc.stop(t + pDecay + 0.06)
    }
  }
}

/**
 * Physical Primitive #3 — IMAX Cinema Sub-Bass Shockwave Drop.
 * Combines a deep rolling sine sub-drop (startHz -> endHz), a 22ms soft-saturated
 * chest-impact transient punch, and a lowpass air-blast tail for physical weight.
 */
export function playCinemaSubDrop(
  ctx: AudioContext,
  route: VoiceRouter,
  brownNoise: AudioBuffer,
  opts: {
    startTime: number
    startHz: number
    endHz: number
    dropSec: number
    tailSec: number
    gain: number
    airGain?: number
    pan?: number
  },
): void {
  const t = opts.startTime
  const pan = opts.pan ?? 0

  // Layer 1: Deep fundamental sine sub-bass drop
  const sub = ctx.createOscillator()
  const subEnv = ctx.createGain()
  sub.type = 'sine'
  sub.frequency.setValueAtTime(opts.startHz, t)
  sub.frequency.exponentialRampToValueAtTime(Math.max(28, opts.endHz), t + opts.dropSec)

  subEnv.gain.setValueAtTime(0.0001, t)
  subEnv.gain.linearRampToValueAtTime(Math.max(0.0002, opts.gain), t + 0.01)
  subEnv.gain.exponentialRampToValueAtTime(0.0001, t + opts.tailSec)

  sub.connect(subEnv)
  route(subEnv, pan, { dry: 0.92, chamber: 0.25, cathedral: 0.42, delay: 0 })
  sub.start(t)
  sub.stop(t + opts.tailSec + 0.06)

  // Layer 2: 22ms warm soft-saturated chest-impact punch (audible even on compact laptop speakers)
  const punch = ctx.createOscillator()
  const punchLP = ctx.createBiquadFilter()
  const punchEnv = ctx.createGain()
  punch.type = 'triangle'
  punch.frequency.setValueAtTime(opts.startHz * 1.65, t)
  punch.frequency.exponentialRampToValueAtTime(Math.max(42, opts.endHz * 1.25), t + 0.024)
  punchLP.type = 'lowpass'
  punchLP.frequency.value = 340
  punchEnv.gain.setValueAtTime(0.0001, t)
  punchEnv.gain.linearRampToValueAtTime(Math.max(0.0002, opts.gain * 0.62), t + 0.0025)
  punchEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.048)

  punch.connect(punchLP)
  punchLP.connect(punchEnv)
  route(punchEnv, pan, { dry: 0.9, chamber: 0.35, cathedral: 0.12, delay: 0 })
  punch.start(t)
  punch.stop(t + 0.06)

  // Layer 3: Lowpass air-wave pressure tail
  spawnDopplerNoise(ctx, route, brownNoise, {
    startTime: t,
    duration: Math.min(0.45, opts.tailSec * 0.65),
    filterType: 'lowpass',
    freqStart: 420,
    freqEnd: 78,
    q: 0.85,
    peakGain: opts.gain * (opts.airGain ?? 0.58),
    attack: 0.005,
    panStart: pan,
    sends: { dry: 0.78, chamber: 0.45, cathedral: 0.55, delay: 0 },
  })
}

/**
 * Physical Primitive #4 — True Exponential Reverse-Tape Suction Swell.
 * Drives stereo-converging noise & optional harmonic oscillator with an accelerating
 * convex exponential gain curve that hard-cuts to silence in 2ms at climax.
 */
export function playReverseSwell(
  ctx: AudioContext,
  route: VoiceRouter,
  noiseBuffer: AudioBuffer,
  opts: {
    startTime: number
    durationSec: number
    freqStart: number
    freqEnd: number
    q: number
    peakGain: number
    panStart: number
    panEnd: number
    sends: SpatialSends
    harmonicStartHz?: number
    harmonicEndHz?: number
    harmonicGain?: number
  },
): void {
  const t = opts.startTime
  const dur = Math.max(0.08, opts.durationSec)
  const cutTime = t + dur

  // Convex accelerating reverse-tape envelope curve (slow rise -> razor steep climax -> 2ms cliff drop!)
  const steps = 64
  const curve = new Float32Array(steps)
  const floor = Math.max(0.0002, opts.peakGain * 0.015)
  for (let i = 0; i < steps - 1; i++) {
    const u = i / (steps - 2)
    curve[i] = floor * Math.pow(opts.peakGain / floor, Math.pow(u, 2.35))
  }
  curve[steps - 1] = 0.0001

  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer
  const maxOffset = Math.max(0, noiseBuffer.duration - dur - 0.05)
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.Q.value = opts.q
  bp.frequency.setValueAtTime(Math.max(40, opts.freqStart), t)
  bp.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), cutTime)

  const env = ctx.createGain()
  env.gain.setValueCurveAtTime(curve, t, dur)

  src.connect(bp)
  bp.connect(env)
  const panner = route(env, opts.panStart, opts.sends)
  if (panner && Math.abs(opts.panEnd - opts.panStart) > 0.005) {
    panner.pan.setValueAtTime(Math.max(-0.68, Math.min(0.68, opts.panStart)), t)
    panner.pan.linearRampToValueAtTime(Math.max(-0.68, Math.min(0.68, opts.panEnd)), cutTime)
  }

  src.start(t, Math.random() * maxOffset, dur + 0.02)
  src.stop(cutTime + 0.025)

  // Optional converging harmonic bass pull synced to the exact same reverse-exponential cliff
  if (opts.harmonicStartHz && opts.harmonicEndHz && (opts.harmonicGain ?? 0) > 0.001) {
    const hCurve = new Float32Array(steps)
    const hPeak = opts.harmonicGain!
    const hFloor = Math.max(0.0002, hPeak * 0.018)
    for (let i = 0; i < steps - 1; i++) {
      const u = i / (steps - 2)
      hCurve[i] = hFloor * Math.pow(hPeak / hFloor, Math.pow(u, 2.2))
    }
    hCurve[steps - 1] = 0.0001

    const osc = ctx.createOscillator()
    const lp = ctx.createBiquadFilter()
    const hEnv = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(opts.harmonicStartHz, t)
    osc.frequency.exponentialRampToValueAtTime(Math.max(32, opts.harmonicEndHz), cutTime)
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(Math.max(120, opts.harmonicStartHz * 3.8), t)
    lp.frequency.exponentialRampToValueAtTime(Math.max(90, opts.harmonicEndHz * 2.1), cutTime)
    hEnv.gain.setValueCurveAtTime(hCurve, t, dur)

    osc.connect(lp)
    lp.connect(hEnv)
    route(hEnv, 0, {
      dry: opts.sends.dry,
      chamber: opts.sends.chamber * 0.8,
      cathedral: opts.sends.cathedral * 0.55,
      delay: 0,
    })
    osc.start(t)
    osc.stop(cutTime + 0.025)
  }
}

/**
 * Flexible stereo Doppler-panning filtered noise primitive with optional 2-stage formant sweep.
 */
export function spawnDopplerNoise(
  ctx: AudioContext,
  route: VoiceRouter,
  buffer: AudioBuffer,
  opts: {
    startTime: number
    duration: number
    filterType: BiquadFilterType
    freqStart: number
    freqMid?: number
    freqMidRatio?: number
    freqEnd: number
    q: number
    peakGain: number
    attack: number
    panStart: number
    panEnd?: number
    sends: SpatialSends
  },
): void {
  const t = opts.startTime
  const dur = Math.max(0.004, opts.duration)
  const src = ctx.createBufferSource()
  src.buffer = buffer
  const maxOffset = Math.max(0, buffer.duration - dur - 0.04)

  const filter = ctx.createBiquadFilter()
  filter.type = opts.filterType
  filter.Q.value = opts.q
  filter.frequency.setValueAtTime(Math.max(30, opts.freqStart), t)
  if (opts.freqMid !== undefined) {
    const midTime = t + dur * (opts.freqMidRatio ?? 0.48)
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqMid), midTime)
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), t + dur)
  } else if (Math.abs(opts.freqEnd - opts.freqStart) > 1) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), t + dur)
  }

  const env = ctx.createGain()
  const atk = Math.min(dur * 0.85, Math.max(0.0006, opts.attack))
  env.gain.setValueAtTime(0.0001, t)
  env.gain.linearRampToValueAtTime(Math.max(0.0002, opts.peakGain), t + atk)
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur)

  src.connect(filter)
  filter.connect(env)
  const panner = route(env, opts.panStart, opts.sends)
  if (panner && opts.panEnd !== undefined && Math.abs(opts.panEnd - opts.panStart) > 0.005) {
    panner.pan.setValueAtTime(Math.max(-0.68, Math.min(0.68, opts.panStart)), t)
    panner.pan.linearRampToValueAtTime(Math.max(-0.68, Math.min(0.68, opts.panEnd)), t + dur)
  }

  src.start(t, Math.random() * maxOffset, dur + 0.025)
  src.stop(t + dur + 0.035)
}
