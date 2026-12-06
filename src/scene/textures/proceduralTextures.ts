import * as THREE from 'three'

export interface ProceduralTexturePack {
  celadonMap: THREE.CanvasTexture
  celadonRoughnessMap: THREE.CanvasTexture
  celadonBumpMap: THREE.CanvasTexture
  magmaMap: THREE.CanvasTexture
  magmaRoughnessMap: THREE.CanvasTexture
  magmaBumpMap: THREE.CanvasTexture
  magmaEmissiveMap: THREE.CanvasTexture
  inkMistSprite: THREE.CanvasTexture
  bokehSprite: THREE.CanvasTexture
  emberSprite: THREE.CanvasTexture
  telemetryDotSprite: THREE.CanvasTexture
  dispose: () => void
}

function hash2D(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(Math.floor(seed * 1000), 1442695041)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)

  const a = hash2D(ix, iy, seed)
  const b = hash2D(ix + 1, iy, seed)
  const c = hash2D(ix, iy + 1, seed)
  const d = hash2D(ix + 1, iy + 1, seed)

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}

function fbm2D(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0
  let amp = 0.5
  let freq = 1
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq, seed + i * 19.3)
    freq *= 2.03
    amp *= 0.5
  }
  return sum
}

/**
 * Returns { edgeDist: F2 - F1, cellId } for Voronoi crack networks.
 */
function voronoiEdge(x: number, y: number, seed: number): { edgeDist: number; cellId: number } {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  let f1 = 10
  let f2 = 10
  let cellId = 0

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx
      const cy = iy + dy
      const px = cx + 0.12 + 0.76 * hash2D(cx, cy, seed)
      const py = cy + 0.12 + 0.76 * hash2D(cx, cy, seed + 41.7)
      const dist = Math.hypot(px - x, py - y)
      if (dist < f1) {
        f2 = f1
        f1 = dist
        cellId = hash2D(cx, cy, seed + 93.1)
      } else if (dist < f2) {
        f2 = dist
      }
    }
  }
  return { edgeDist: f2 - f1, cellId }
}

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val))
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

function makeCanvas(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('2D canvas context unavailable')
  }
  return { canvas, ctx }
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  colorSpace: THREE.ColorSpace = THREE.NoColorSpace,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = colorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.anisotropy = 8
  tex.needsUpdate = true
  return tex
}

function buildCeladonTextures(size = 512): {
  map: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
} {
  const albedo = makeCanvas(size)
  const rough = makeCanvas(size)
  const bump = makeCanvas(size)

  const aData = albedo.ctx.createImageData(size, size)
  const rData = rough.ctx.createImageData(size, size)
  const bData = bump.ctx.createImageData(size, size)

  for (let y = 0; y < size; y++) {
    // Three.js CanvasTexture flipY=true => y=size-1 maps to v=0 (petal base/heart)
    const v = 1 - y / (size - 1)
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1)
      const centeredU = (u - 0.5) * 2 // -1..1 across petal width

      // Subtle celadon-jade porcelain tonal glaze gradient
      const cloud = fbm2D(u * 4.5, v * 5.2, 11.4, 4)
      const baseMix = smoothstep(0.0, 0.72, v)
      const rimLift = smoothstep(0.42, 0.96, Math.abs(centeredU))

      // Song Ru-ware celadon palette: deeper jade-celadon base shadow -> luminous sky-celadon -> pale jade margin
      let r = 104 + baseMix * 88 + rimLift * 18 + (cloud - 0.5) * 14
      let g = 144 + baseMix * 64 + rimLift * 14 + (cloud - 0.5) * 13
      let b = 136 + baseMix * 62 + rimLift * 12 + (cloud - 0.5) * 12

      // Kaipian (开片) porcelain crackle glaze — primary + delicate secondary network
      const wx = u * 7.2 + (fbm2D(u * 4, v * 4, 23.1, 3) - 0.5) * 0.55
      const wy = v * 9.8 + (fbm2D(u * 4, v * 4, 57.8, 3) - 0.5) * 0.55
      const v1 = voronoiEdge(wx, wy, 3.7)
      const v2 = voronoiEdge(wx * 2.15 + 1.3, wy * 2.15 - 0.9, 17.2)

      const primaryCrack = 1 - smoothstep(0.008, 0.038, v1.edgeDist)
      const microCrack = (1 - smoothstep(0.005, 0.025, v2.edgeDist)) * 0.5
      const crackMask = clamp01(primaryCrack * 0.84 + microCrack * 0.54)

      // Subtle mineral pooling inside larger glaze tiles
      const tileTone = (v1.cellId - 0.5) * 9.5
      r += tileTone
      g += tileTone * 1.12
      b += tileTone * 1.05

      // Richer Song ink-jade crackle hairline tint
      r = r * (1 - crackMask * 0.52) + 52 * (crackMask * 0.52)
      g = g * (1 - crackMask * 0.48) + 74 * (crackMask * 0.48)
      b = b * (1 - crackMask * 0.5) + 70 * (crackMask * 0.5)

      // Faint pale-gold botanical veins fanning gracefully from v=0 -> v=1
      const fanSpread = 0.25 + 0.85 * Math.pow(v, 0.78)
      const veinCoord = (centeredU / fanSpread) * 7.5
      const warpVein = (fbm2D(u * 6, v * 6, 81.2, 3) - 0.5) * 0.35
      const ribDist = Math.abs(Math.sin((veinCoord + warpVein) * Math.PI))
      const mainMidrib = 1 - smoothstep(0.0, 0.048, Math.abs(centeredU + warpVein * 0.04))
      const fineVeins = Math.pow(1 - clamp01(ribDist), 12) * smoothstep(0.02, 0.16, v) * (1 - smoothstep(0.76, 0.98, v))
      const goldVein = clamp01(mainMidrib * 0.54 * (1 - v * 0.48) + fineVeins * 0.58)

      // Blend delicate champagne gold (#D4B168) into celadon glaze
      r = r * (1 - goldVein * 0.64) + 214 * (goldVein * 0.64)
      g = g * (1 - goldVein * 0.64) + 178 * (goldVein * 0.64)
      b = b * (1 - goldVein * 0.64) + 102 * (goldVein * 0.64)

      // Celadon-ink wash accent near outer tip margin
      const tipInk = smoothstep(0.78, 1.0, v) * 0.24
      r = r * (1 - tipInk) + 72 * tipInk
      g = g * (1 - tipInk) + 106 * tipInk
      b = b * (1 - tipInk) + 100 * tipInk

      const idx = (y * size + x) * 4
      aData.data[idx] = Math.round(clamp01(r / 255) * 255)
      aData.data[idx + 1] = Math.round(clamp01(g / 255) * 255)
      aData.data[idx + 2] = Math.round(clamp01(b / 255) * 255)
      aData.data[idx + 3] = 255

      // Glossy porcelain roughness (~0.16), rougher in crackle seams (~0.45), metallic sheen along gold veins
      const roughVal = clamp01(0.15 + crackMask * 0.28 + (cloud - 0.5) * 0.05 - goldVein * 0.05)
      const rByte = Math.round(roughVal * 255)
      rData.data[idx] = rByte
      rData.data[idx + 1] = rByte
      rData.data[idx + 2] = rByte
      rData.data[idx + 3] = 255

      // Bump: recessed crackle grooves, gently embossed botanical veins
      const bumpVal = clamp01(0.5 - crackMask * 0.34 + goldVein * 0.26 + (cloud - 0.5) * 0.06)
      const bByte = Math.round(bumpVal * 255)
      bData.data[idx] = bByte
      bData.data[idx + 1] = bByte
      bData.data[idx + 2] = bByte
      bData.data[idx + 3] = 255
    }
  }

  albedo.ctx.putImageData(aData, 0, 0)
  rough.ctx.putImageData(rData, 0, 0)
  bump.ctx.putImageData(bData, 0, 0)

  return {
    map: finalizeTexture(albedo.canvas, THREE.SRGBColorSpace),
    roughnessMap: finalizeTexture(rough.canvas),
    bumpMap: finalizeTexture(bump.canvas),
  }
}

function buildMagmaTextures(size = 512): {
  map: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
  emissiveMap: THREE.CanvasTexture
} {
  const albedo = makeCanvas(size)
  const rough = makeCanvas(size)
  const bump = makeCanvas(size)
  const emissive = makeCanvas(size)

  const aData = albedo.ctx.createImageData(size, size)
  const rData = rough.ctx.createImageData(size, size)
  const bData = bump.ctx.createImageData(size, size)
  const eData = emissive.ctx.createImageData(size, size)

  for (let y = 0; y < size; y++) {
    // v=0 is petal heart/base (hottest), v=1 is outer petal tip (cooled obsidian)
    const v = 1 - y / (size - 1)
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1)
      const centeredU = (u - 0.5) * 2

      // Multi-octave volcanic ash & scorched basalt grain
      const rockFbm = fbm2D(u * 11.0, v * 13.0, 103.5, 5)
      const finePits = fbm2D(u * 28.0, v * 32.0, 219.1, 3)

      // Domain-warped Voronoi for rugged volcanic crust plates & glowing lava fissures
      const warpX = (fbm2D(u * 5.2, v * 6.0, 31.4, 4) - 0.5) * 1.1
      const warpY = (fbm2D(u * 5.2, v * 6.0, 67.9, 4) - 0.5) * 1.1
      const majorCell = voronoiEdge(u * 5.6 + warpX, v * 7.8 + warpY, 12.6)
      const minorCell = voronoiEdge(u * 12.0 - warpY * 0.7, v * 15.5 + warpX * 0.7, 45.2)

      // Thermal falloff: blazing hot near flower heart (v -> 0), cooling toward petal tip & edges
      const radialHeat = Math.pow(1 - clamp01(v * 0.92 + Math.abs(centeredU) * 0.2), 1.35)
      const heartPool = Math.pow(1 - smoothstep(0.0, 0.36, v), 1.8) * (1 - Math.abs(centeredU) * 0.35)

      // Fissures widen slightly toward the hot heart and narrow to hairline glow near outer margin
      const majorWidth = 0.045 + radialHeat * 0.085
      const minorWidth = 0.025 + radialHeat * 0.04
      const majorCrack = 1 - smoothstep(0.008, majorWidth, majorCell.edgeDist)
      const minorCrack = (1 - smoothstep(0.005, minorWidth, minorCell.edgeDist)) * 0.65

      // Radial lava veins streaming out of the flower heart
      const veinHeat =
        Math.pow(1 - Math.abs(Math.sin((centeredU * 3.8 + warpX * 0.9) * Math.PI)), 10) *
        Math.pow(1 - v, 1.5) *
        0.55

      const crackStrength = clamp01(Math.max(majorCrack, minorCrack * 0.85, veinHeat))
      const glowHeat = clamp01(crackStrength * (0.28 + radialHeat * 1.15) + heartPool * 0.88)

      // Charred basalt albedo (#141111 - #2A2220), slightly lighter ash ridges
      const crustTone = 16 + rockFbm * 22 + finePits * 10 + majorCell.cellId * 7
      const rCol = crustTone * 1.12 + glowHeat * 36
      const gCol = crustTone * 0.96 + glowHeat * 10
      const bCol = crustTone * 0.92

      // Incandescent blackbody ramp: dark red -> blazing orange -> molten yellow-white core
      const coreWhite = Math.pow(clamp01((glowHeat - 0.62) / 0.38), 1.5)
      const orangeMid = Math.pow(clamp01((glowHeat - 0.18) / 0.82), 1.15)
      const redEdge = Math.pow(clamp01(glowHeat * 1.35), 0.9)

      const er = clamp01(redEdge * 1.05 + coreWhite * 0.25)
      const eg = clamp01(orangeMid * 0.62 + coreWhite * 0.45)
      const eb = clamp01(coreWhite * 0.48 + orangeMid * 0.05)

      const idx = (y * size + x) * 4
      aData.data[idx] = Math.round(clamp01(rCol / 255) * 255)
      aData.data[idx + 1] = Math.round(clamp01(gCol / 255) * 255)
      aData.data[idx + 2] = Math.round(clamp01(bCol / 255) * 255)
      aData.data[idx + 3] = 255

      eData.data[idx] = Math.round(er * 255)
      eData.data[idx + 1] = Math.round(eg * 255)
      eData.data[idx + 2] = Math.round(eb * 255)
      eData.data[idx + 3] = 255

      // Charred rock has high roughness (~0.88), molten lava channels are glossy liquid glass (~0.24)
      const roughVal = clamp01(0.84 + rockFbm * 0.12 - crackStrength * 0.62)
      const rByte = Math.round(roughVal * 255)
      rData.data[idx] = rByte
      rData.data[idx + 1] = rByte
      rData.data[idx + 2] = rByte
      rData.data[idx + 3] = 255

      // Deeply carved cracks, rough jagged rock plates
      const bumpVal = clamp01(0.55 + rockFbm * 0.28 + finePits * 0.14 - crackStrength * 0.68)
      const bByte = Math.round(bumpVal * 255)
      bData.data[idx] = bByte
      bData.data[idx + 1] = bByte
      bData.data[idx + 2] = bByte
      bData.data[idx + 3] = 255
    }
  }

  albedo.ctx.putImageData(aData, 0, 0)
  rough.ctx.putImageData(rData, 0, 0)
  bump.ctx.putImageData(bData, 0, 0)
  emissive.ctx.putImageData(eData, 0, 0)

  return {
    map: finalizeTexture(albedo.canvas, THREE.SRGBColorSpace),
    roughnessMap: finalizeTexture(rough.canvas),
    bumpMap: finalizeTexture(bump.canvas),
    emissiveMap: finalizeTexture(emissive.canvas, THREE.SRGBColorSpace),
  }
}

function buildInkMistSprite(size = 128): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(size)
  const half = size / 2
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half)
  grad.addColorStop(0.0, 'rgba(65, 86, 82, 0.55)')
  grad.addColorStop(0.32, 'rgba(84, 108, 102, 0.28)')
  grad.addColorStop(0.68, 'rgba(116, 134, 128, 0.08)')
  grad.addColorStop(1.0, 'rgba(116, 134, 128, 0.0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  return finalizeTexture(canvas, THREE.SRGBColorSpace)
}

function buildBokehSprite(size = 128): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(size)
  const half = size / 2

  // Authentic dreamy f/1.2 optical lens bokeh: soft creamy disc with delicate feathered falloff
  const disc = ctx.createRadialGradient(half, half, 0, half, half, half * 0.94)
  disc.addColorStop(0.0, 'rgba(255, 255, 255, 0.52)')
  disc.addColorStop(0.45, 'rgba(255, 255, 255, 0.34)')
  disc.addColorStop(0.72, 'rgba(255, 255, 255, 0.22)')
  disc.addColorStop(0.84, 'rgba(255, 255, 255, 0.16)')
  disc.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)')

  ctx.fillStyle = disc
  ctx.beginPath()
  ctx.arc(half, half, half * 0.94, 0, Math.PI * 2)
  ctx.fill()
  return finalizeTexture(canvas, THREE.SRGBColorSpace)
}

function buildEmberSprite(size = 96): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(size)
  const half = size / 2
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half)
  grad.addColorStop(0.0, 'rgba(255, 248, 220, 1.0)')
  grad.addColorStop(0.22, 'rgba(255, 165, 65, 0.92)')
  grad.addColorStop(0.54, 'rgba(255, 78, 18, 0.36)')
  grad.addColorStop(1.0, 'rgba(180, 24, 0, 0.0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  return finalizeTexture(canvas, THREE.SRGBColorSpace)
}

function buildTelemetryDotSprite(size = 64): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(size)
  const half = size / 2
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half)
  grad.addColorStop(0.0, 'rgba(240, 254, 255, 1.0)')
  grad.addColorStop(0.28, 'rgba(115, 238, 255, 0.85)')
  grad.addColorStop(0.62, 'rgba(30, 188, 232, 0.18)')
  grad.addColorStop(1.0, 'rgba(0, 140, 190, 0.0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  return finalizeTexture(canvas, THREE.SRGBColorSpace)
}

export function createProceduralTexturePack(): ProceduralTexturePack {
  const celadon = buildCeladonTextures(384)
  const magma = buildMagmaTextures(384)
  const inkMistSprite = buildInkMistSprite(128)
  const bokehSprite = buildBokehSprite(128)
  const emberSprite = buildEmberSprite(96)
  const telemetryDotSprite = buildTelemetryDotSprite(64)

  const all = [
    celadon.map,
    celadon.roughnessMap,
    celadon.bumpMap,
    magma.map,
    magma.roughnessMap,
    magma.bumpMap,
    magma.emissiveMap,
    inkMistSprite,
    bokehSprite,
    emberSprite,
    telemetryDotSprite,
  ]

  return {
    celadonMap: celadon.map,
    celadonRoughnessMap: celadon.roughnessMap,
    celadonBumpMap: celadon.bumpMap,
    magmaMap: magma.map,
    magmaRoughnessMap: magma.roughnessMap,
    magmaBumpMap: magma.bumpMap,
    magmaEmissiveMap: magma.emissiveMap,
    inkMistSprite,
    bokehSprite,
    emberSprite,
    telemetryDotSprite,
    dispose: () => {
      for (const tex of all) {
        tex.dispose()
      }
    },
  }
}
