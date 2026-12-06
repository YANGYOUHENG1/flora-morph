import * as THREE from 'three'

export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)) // ~137.507764 deg

export interface PetalSpec {
  index: number
  tier: number // 0 (innermost bud) .. 4 (outermost grand petals)
  tierNorm: number // 0..1
  angle: number // phyllotaxis azimuth around Y
  radius: number // radial offset on receptacle
  yOffset: number // vertical placement on receptacle
  length: number
  maxWidth: number
  cupDepth: number
  inwardCurl: number
  tipReflex: number
  closedTilt: number // bloom = 0
  openTilt: number // bloom = 1
  seed: number
}

export interface PetalGeometryOptions {
  length: number
  maxWidth: number
  cupDepth: number
  inwardCurl: number
  tipReflex: number
  seed: number
  petalIndex?: number
  uSegments?: number
  vSegments?: number
}

/**
 * Generates a high-subdivision sculptural botanical petal centered at its base (0,0,0),
 * extending upward along +Y with concave cupping toward -Z (flower center) and organic margin waves.
 */
export function createPetalGeometry(opts: PetalGeometryOptions): THREE.BufferGeometry {
  const uSeg = opts.uSegments ?? 14
  const vSeg = opts.vSegments ?? 20
  const vertCount = (uSeg + 1) * (vSeg + 1)

  const positions = new Float32Array(vertCount * 3)
  const uvs = new Float32Array(vertCount * 2)
  const petalVAttr = new Float32Array(vertCount)
  const edgeMaskAttr = new Float32Array(vertCount)
  const petalIdxAttr = new Float32Array(vertCount)
  petalIdxAttr.fill(opts.petalIndex ?? 0)

  const { length, maxWidth, cupDepth, inwardCurl, tipReflex, seed } = opts

  let ptr = 0
  let uvPtr = 0
  let attrPtr = 0

  for (let iv = 0; iv <= vSeg; iv++) {
    const v = iv / vSeg // 0 (base) -> 1 (tip)

    // Lush botanical silhouette width profile:
    // Narrow clawed base -> full sculptural belly (~v=0.52) -> graceful acuminate point
    const baseTaper = Math.pow(Math.sin(Math.pow(v, 0.72) * Math.PI), 0.78)
    const tipPinch = 1 - 0.18 * Math.pow(v, 4.0)
    const baseFoot = 0.14 * (1 - v) * (1 - v)
    const halfWidth = maxWidth * 0.5 * Math.max(0.0, baseTaper * tipPinch + baseFoot * (1 - Math.pow(v, 0.35)))

    // Longitudinal spine profile (y and z):
    // Bowls gently outward near base, curves inward through belly, then gently reflexes at the tip
    const baseBow = Math.sin(Math.min(1, v * 1.45) * Math.PI * 0.5) * 0.14 * length
    const bellyCup = -inwardCurl * Math.pow(Math.sin(v * Math.PI), 1.35) * length
    const reflex = tipReflex * Math.pow(Math.max(0, (v - 0.58) / 0.42), 2.15) * length
    const spineZ = baseBow + bellyCup + reflex

    // Slight graceful shortening of Y as the petal arches forward/back
    const spineY =
      length * (v - 0.06 * Math.abs(inwardCurl) * Math.pow(v, 2.2) - 0.05 * Math.max(0, tipReflex) * Math.pow(v, 3.0))

    // Cupping envelope peaks mid-petal and softens gracefully at tip
    const cupEnvelope = Math.sin(v * Math.PI) * (0.45 + 0.55 * (1 - v * 0.45))

    for (let iu = 0; iu <= uSeg; iu++) {
      const uNorm = iu / uSeg // 0..1
      const u = uNorm * 2 - 1 // -1..1
      const absU = Math.abs(u)

      // Subtle organic edge undulation seeded per petal
      const marginMask = Math.pow(absU, 2.2) * Math.sin(v * Math.PI)
      const ruffleWave =
        (Math.sin(v * Math.PI * 3.0 + seed * 6.2831 + u * 1.6) * 0.6 +
          Math.sin(v * Math.PI * 5.0 - seed * 11.3 + u * 2.8) * 0.4) *
        marginMask *
        0.042 *
        length

      // Organic micro-asymmetry across left/right width
      const widthWave = 1 + 0.045 * Math.sin(v * Math.PI * 2.5 + seed * 9.4) * Math.sign(u) * Math.sin(v * Math.PI)
      const x = u * halfWidth * widthWave

      // Transverse concave channel (edges curve inward toward -Z around the flower heart)
      const transverseCup = -cupDepth * (u * u) * cupEnvelope * length

      // Subtle central midrib crease & delicate radial botanical fluting
      const midribGroove = -0.022 * Math.exp(-absU * absU * 26.0) * Math.sin(v * Math.PI) * length
      const radialFlutes = 0.0085 * Math.cos(absU * Math.PI * 5.0) * Math.sin(v * Math.PI) * (1 - absU * 0.3) * length

      // Soft curved lip lift near outer rim
      const edgeLip = 0.032 * Math.pow(absU, 3.2) * Math.pow(v, 1.4) * (1 - v * 0.35) * length

      // Slight graceful pointed tip arch along Y
      const yEdgeDrop = -0.028 * (u * u) * Math.sin(v * Math.PI) * length

      const y = spineY + yEdgeDrop
      const z = spineZ + transverseCup + midribGroove + radialFlutes + edgeLip + ruffleWave

      positions[ptr++] = x
      positions[ptr++] = y
      positions[ptr++] = z

      uvs[uvPtr++] = uNorm
      uvs[uvPtr++] = v

      petalVAttr[attrPtr] = v
      edgeMaskAttr[attrPtr] = absU
      attrPtr++
    }
  }

  const indices: number[] = []
  const row = uSeg + 1
  for (let iv = 0; iv < vSeg; iv++) {
    for (let iu = 0; iu < uSeg; iu++) {
      const a = iv * row + iu
      const b = a + 1
      const c = a + row
      const d = c + 1
      indices.push(a, b, c)
      indices.push(b, d, c)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geo.setAttribute('aPetalV', new THREE.BufferAttribute(petalVAttr, 1))
  geo.setAttribute('aEdgeMask', new THREE.BufferAttribute(edgeMaskAttr, 1))
  geo.setAttribute('aPetalIdx', new THREE.BufferAttribute(petalIdxAttr, 1))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

/**
 * Generates 40 phyllotaxis petal specifications organized across 5 botanical tiers
 * strictly following the golden angle (137.507764 deg).
 */
export function buildPhyllotaxisSpecs(): PetalSpec[] {
  const tierCounts = [6, 7, 9, 9, 9] // Total: 40 petals across 5 tiers
  const specs: PetalSpec[] = []
  let globalIdx = 0

  for (let tier = 0; tier < tierCounts.length; tier++) {
    const count = tierCounts[tier]
    const tierNorm = tier / (tierCounts.length - 1) // 0..1

    for (let k = 0; k < count; k++) {
      const localProgress = k / Math.max(1, count - 1)
      const progress = (globalIdx + 0.5) / 40
      const seed = ((globalIdx * 0.61803398875) % 1) + tier * 0.137

      // Strict golden-angle spiral azimuth
      const angle = globalIdx * GOLDEN_ANGLE

      // Spiral radius expands smoothly from floral heart to outer calyx rim
      const radius = 0.14 + Math.pow(progress, 0.78) * 0.42
      const yOffset = 0.18 - Math.pow(progress, 1.08) * 0.28

      // Petal dimensions grow progressively outward from tight bud core to grand outer petals
      const length = 1.06 + tierNorm * 0.96 + localProgress * 0.08 + Math.sin(globalIdx * 1.9) * 0.035
      const maxWidth = 0.54 + tierNorm * 0.58 + Math.cos(globalIdx * 2.3) * 0.025

      // Inner petals cup deeper & curl inward; outer petals flatten gently & reflex at tips
      const cupDepth = 0.25 - tierNorm * 0.105
      const inwardCurl = 0.24 * (1 - tierNorm * 0.92)
      const tipReflex = -0.05 + tierNorm * 0.24

      // Bloom range (in radians): 0% = sculpted tight bud, 100% = full radiant blossom
      const closedTilt = 0.11 + tierNorm * 0.27
      const openTilt = 0.42 + Math.pow(tierNorm, 0.92) * 1.08

      specs.push({
        index: globalIdx,
        tier,
        tierNorm,
        angle,
        radius,
        yOffset,
        length,
        maxWidth,
        cupDepth,
        inwardCurl,
        tipReflex,
        closedTilt,
        openTilt,
        seed,
      })

      globalIdx++
    }
  }

  return specs
}

/**
 * Samples evenly distributed points directly from a petal's geometry so the Telemetry
 * surface point cloud transforms and blooms in exact lockstep with each petal.
 */
export function createPetalPointCloudGeometry(
  petalGeo: THREE.BufferGeometry,
  strideU = 2,
  strideV = 2,
  uSeg = 14,
  vSeg = 20,
): THREE.BufferGeometry {
  const posAttr = petalGeo.getAttribute('position') as THREE.BufferAttribute
  const uvAttr = petalGeo.getAttribute('uv') as THREE.BufferAttribute
  const normAttr = petalGeo.getAttribute('normal') as THREE.BufferAttribute
  const row = uSeg + 1

  const sampledPos: number[] = []
  const sampledV: number[] = []
  const sampledRand: number[] = []

  for (let iv = 2; iv <= vSeg; iv += strideV) {
    for (let iu = 0; iu <= uSeg; iu += strideU) {
      const idx = iv * row + iu
      const nx = normAttr.getX(idx)
      const ny = normAttr.getY(idx)
      const nz = normAttr.getZ(idx)

      // Offset by a hair along normal to avoid z-fighting with petal core
      sampledPos.push(
        posAttr.getX(idx) + nx * 0.008,
        posAttr.getY(idx) + ny * 0.008,
        posAttr.getZ(idx) + nz * 0.008,
      )
      sampledV.push(uvAttr.getY(idx))
      const h = Math.sin(idx * 12.9898 + iv * 78.233) * 43758.5453
      sampledRand.push(h - Math.floor(h))
    }
  }

  // Trace outer margin silhouette with clean telemetry beacons
  for (let iv = 3; iv <= vSeg; iv += 2) {
    for (const iu of [0, uSeg]) {
      const idx = iv * row + iu
      sampledPos.push(posAttr.getX(idx), posAttr.getY(idx), posAttr.getZ(idx))
      sampledV.push(uvAttr.getY(idx))
      sampledRand.push(0.92)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(sampledPos, 3))
  geo.setAttribute('aPetalV', new THREE.Float32BufferAttribute(sampledV, 1))
  geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(sampledRand, 1))
  return geo
}

function sanitizeGeometryNormals(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  geo.computeVertexNormals()
  const norm = geo.getAttribute('normal') as THREE.BufferAttribute | undefined
  if (!norm) return geo
  for (let i = 0; i < norm.count; i++) {
    const nx = norm.getX(i)
    const ny = norm.getY(i)
    const nz = norm.getZ(i)
    const len = Math.hypot(nx, ny, nz)
    if (!Number.isFinite(len) || len < 1e-4) {
      norm.setXYZ(i, 0, 1, 0)
    } else if (Math.abs(len - 1) > 1e-3) {
      norm.setXYZ(i, nx / len, ny / len, nz / len)
    }
  }
  norm.needsUpdate = true
  return geo
}

/**
 * Sculpted floral receptacle cup transitioning seamlessly into the upper stem collar.
 */
export function createReceptacleGeometry(): THREE.BufferGeometry {
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.002, -0.78),
    new THREE.Vector2(0.085, -0.75),
    new THREE.Vector2(0.11, -0.52),
    new THREE.Vector2(0.18, -0.34),
    new THREE.Vector2(0.36, -0.18),
    new THREE.Vector2(0.56, -0.06),
    new THREE.Vector2(0.58, 0.06),
    new THREE.Vector2(0.46, 0.14),
    new THREE.Vector2(0.24, 0.16),
    new THREE.Vector2(0.002, 0.18),
  ]
  const geo = new THREE.LatheGeometry(profile, 36)
  return sanitizeGeometryNormals(geo)
}

/**
 * Sculpted central pistil/ovary heart dome nestled inside the stamen ring.
 */
export function createPistilGeometry(): THREE.BufferGeometry {
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.002, 0.08),
    new THREE.Vector2(0.19, 0.12),
    new THREE.Vector2(0.23, 0.24),
    new THREE.Vector2(0.18, 0.39),
    new THREE.Vector2(0.11, 0.48),
    new THREE.Vector2(0.055, 0.56),
    new THREE.Vector2(0.002, 0.59),
  ]
  const geo = new THREE.LatheGeometry(profile, 28)
  return sanitizeGeometryNormals(geo)
}

/**
 * Slender sculpted calyx sepals hugging the underside of the receptacle.
 */
export function createCalyxSepalGeometry(seed: number): THREE.BufferGeometry {
  return createPetalGeometry({
    length: 0.92,
    maxWidth: 0.34,
    cupDepth: 0.14,
    inwardCurl: -0.04,
    tipReflex: 0.28,
    seed,
    uSegments: 14,
    vSegments: 22,
  })
}

export interface StamenData {
  filamentGeo: THREE.BufferGeometry
  tipPosition: THREE.Vector3
  tipDirection: THREE.Vector3
  angle: number
  phase: number
}

/**
 * Generates 28 gracefully curved botanical stamens radiating in golden-angle phyllotaxis.
 */
export function buildStamensData(count = 28): StamenData[] {
  const stamens: StamenData[] = []

  for (let i = 0; i < count; i++) {
    const t = i / (count - 1)
    const angle = i * GOLDEN_ANGLE + 0.42
    const baseR = 0.08 + Math.sqrt(t) * 0.22
    const spreadR = 0.16 + Math.sqrt(t) * 0.44
    const height = 0.62 + (1 - t * 0.42) * 0.34 + Math.sin(i * 2.1) * 0.04

    const cosA = Math.cos(angle)
    const sinA = Math.sin(angle)

    const p0 = new THREE.Vector3(cosA * baseR, 0.16, sinA * baseR)
    const p1 = new THREE.Vector3(cosA * (baseR + (spreadR - baseR) * 0.32), 0.16 + height * 0.45, sinA * (baseR + (spreadR - baseR) * 0.32))
    const p2 = new THREE.Vector3(cosA * (spreadR * 0.96), 0.16 + height * 0.84, sinA * (spreadR * 0.96))
    const p3 = new THREE.Vector3(cosA * (spreadR * 1.08), 0.16 + height, sinA * (spreadR * 1.08))

    const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3])
    const filamentGeo = new THREE.TubeGeometry(curve, 16, 0.0115 - t * 0.002, 7, false)
    const tipDirection = curve.getTangent(1).normalize()

    stamens.push({
      filamentGeo,
      tipPosition: p3,
      tipDirection,
      angle,
      phase: i * 0.47,
    })
  }

  return stamens
}

/**
 * Bi-lobed organic anther capsule sitting atop each stamen filament (non-degenerate normals).
 */
export function createAntherGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.036, 1)
  geo.scale(0.75, 1.55, 0.65)
  return sanitizeGeometryNormals(geo)
}

/**
 * Gracefully curved botanical stem tapering downward from the receptacle.
 */
export function createStemGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, -0.66, 0.0),
    new THREE.Vector3(0.05, -1.35, 0.04),
    new THREE.Vector3(-0.08, -2.25, -0.06),
    new THREE.Vector3(-0.22, -3.18, -0.14),
    new THREE.Vector3(-0.34, -4.05, -0.18),
  ])

  const tubularSegments = 56
  const radialSegments = 16
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 0.082, radialSegments, false)

  // Apply subtle organic taper + delicate botanical node ridge along the stem
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  const ringStride = radialSegments + 1
  const center = new THREE.Vector3()
  const vPos = new THREE.Vector3()

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments
    curve.getPointAt(t, center)
    const nodeSwell = 1 + 0.09 * Math.exp(-Math.pow((t - 0.36) * 14, 2)) + 0.07 * Math.exp(-Math.pow((t - 0.72) * 14, 2))
    const taper = (1 - t * 0.38) * nodeSwell

    for (let j = 0; j < ringStride; j++) {
      const idx = i * ringStride + j
      vPos.fromBufferAttribute(pos, idx)
      vPos.sub(center).multiplyScalar(taper).add(center)
      pos.setXYZ(idx, vPos.x, vPos.y, vPos.z)
    }
  }

  geo.computeVertexNormals()
  return geo
}

/**
 * Builds razor-thin polar coordinate measurement rings with radial degree ticks
 * for TELEMETRY and CHIMERA modes.
 */
export function createPolarRingGeometry(radius: number, tickCount = 72, includeArcSegments = true): THREE.BufferGeometry {
  const verts: number[] = []
  const circleSegs = 144

  // Main continuous fine circle
  for (let i = 0; i < circleSegs; i++) {
    const a0 = (i / circleSegs) * Math.PI * 2
    const a1 = ((i + 1) / circleSegs) * Math.PI * 2
    verts.push(Math.cos(a0) * radius, 0, Math.sin(a0) * radius)
    verts.push(Math.cos(a1) * radius, 0, Math.sin(a1) * radius)
  }

  // Secondary parallel hairline track offset slightly outward
  if (includeArcSegments) {
    const r2 = radius + 0.09
    for (let q = 0; q < 4; q++) {
      const startDeg = q * 90 + 12
      const endDeg = q * 90 + 78
      const steps = 22
      for (let s = 0; s < steps; s++) {
        const a0 = THREE.MathUtils.degToRad(startDeg + ((endDeg - startDeg) * s) / steps)
        const a1 = THREE.MathUtils.degToRad(startDeg + ((endDeg - startDeg) * (s + 1)) / steps)
        verts.push(Math.cos(a0) * r2, 0, Math.sin(a0) * r2)
        verts.push(Math.cos(a1) * r2, 0, Math.sin(a1) * r2)
      }
    }
  }

  // Precision radial degree ticks (longer cardinal/30-deg ticks)
  for (let i = 0; i < tickCount; i++) {
    const a = (i / tickCount) * Math.PI * 2
    const isCardinal = i % (tickCount / 4) === 0
    const isMajor = i % (tickCount / 12) === 0
    const innerR = radius - (isCardinal ? 0.2 : isMajor ? 0.11 : 0.045)
    const outerR = radius + (isCardinal ? 0.16 : isMajor ? 0.06 : 0.0)
    verts.push(Math.cos(a) * innerR, 0, Math.sin(a) * innerR)
    verts.push(Math.cos(a) * outerR, 0, Math.sin(a) * outerR)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
  return geo
}

/**
 * Merges multiple indexed BufferGeometries sharing position & normal attributes
 * into a single draw call to minimize WebGL state overhead.
 */
export function mergeIndexedGeometries(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0
  let totalIndices = 0

  for (const g of geometries) {
    totalVerts += g.getAttribute('position').count
    const idx = g.getIndex()
    totalIndices += idx ? idx.count : g.getAttribute('position').count
  }

  const positions = new Float32Array(totalVerts * 3)
  const normals = new Float32Array(totalVerts * 3)
  const uvs = new Float32Array(totalVerts * 2)
  const indices = new Uint32Array(totalIndices)

  let vOffset = 0
  let iOffset = 0

  for (const g of geometries) {
    const pos = g.getAttribute('position') as THREE.BufferAttribute
    const norm = g.getAttribute('normal') as THREE.BufferAttribute | undefined
    const uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined
    const count = pos.count

    for (let i = 0; i < count; i++) {
      const o = (vOffset + i) * 3
      positions[o] = pos.getX(i)
      positions[o + 1] = pos.getY(i)
      positions[o + 2] = pos.getZ(i)
      if (norm) {
        normals[o] = norm.getX(i)
        normals[o + 1] = norm.getY(i)
        normals[o + 2] = norm.getZ(i)
      }
      const uo = (vOffset + i) * 2
      if (uv) {
        uvs[uo] = uv.getX(i)
        uvs[uo + 1] = uv.getY(i)
      }
    }

    const idx = g.getIndex()
    if (idx) {
      for (let i = 0; i < idx.count; i++) {
        indices[iOffset++] = idx.getX(i) + vOffset
      }
    } else {
      for (let i = 0; i < count; i++) {
        indices[iOffset++] = vOffset + i
      }
    }

    vOffset += count
  }

  const merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  merged.setIndex(new THREE.BufferAttribute(indices, 1))
  return merged
}

