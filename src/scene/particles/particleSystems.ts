import * as THREE from 'three'
import type { StyleId } from '../../types/flora'
import type { ProceduralTexturePack } from '../textures/proceduralTextures'

interface ParticleWeights {
  inkMist: number
  mercuryOrbs: number
  telemetryAmbient: number
  prismBokeh: number
  magmaEmbers: number
}

const MODE_PARTICLE_WEIGHTS: Record<StyleId, ParticleWeights> = {
  celadon: { inkMist: 1.0, mercuryOrbs: 0.0, telemetryAmbient: 0.0, prismBokeh: 0.0, magmaEmbers: 0.0 },
  mercury: { inkMist: 0.0, mercuryOrbs: 1.0, telemetryAmbient: 0.0, prismBokeh: 0.0, magmaEmbers: 0.0 },
  telemetry: { inkMist: 0.0, mercuryOrbs: 0.0, telemetryAmbient: 1.0, prismBokeh: 0.0, magmaEmbers: 0.0 },
  prism: { inkMist: 0.0, mercuryOrbs: 0.0, telemetryAmbient: 0.0, prismBokeh: 1.0, magmaEmbers: 0.0 },
  magma: { inkMist: 0.0, mercuryOrbs: 0.0, telemetryAmbient: 0.0, prismBokeh: 0.0, magmaEmbers: 1.0 },
  chimera: { inkMist: 0.0, mercuryOrbs: 0.45, telemetryAmbient: 0.82, prismBokeh: 0.0, magmaEmbers: 0.88 },
}

interface OrbSeed {
  radius: number
  angle: number
  speed: number
  yBase: number
  yAmp: number
  yFreq: number
  phase: number
  scale: number
}

export interface FloraParticleSystems {
  group: THREE.Group
  update: (dt: number, elapsed: number, styleId: StyleId) => void
  setPixelRatio: (dpr: number) => void
  getActiveCount: (styleId: StyleId, surfaceCloudCount: number) => number
  dispose: () => void
}

function seededRand(i: number, salt: number): number {
  const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return s - Math.floor(s)
}

/**
 * 100% GPU-animated particle shaders (zero per-frame CPU buffer uploads!)
 * plus lightweight InstancedMesh reflective mercury spheres.
 */
export function createParticleSystems(
  textures: ProceduralTexturePack,
  mercuryDropletMat: THREE.MeshStandardMaterial,
): FloraParticleSystems {
  const group = new THREE.Group()
  const weights: ParticleWeights = { ...MODE_PARTICLE_WEIGHTS.celadon }

  const sharedTime = { value: 0 }
  const sharedDpr = { value: Math.min(window.devicePixelRatio || 1, 1.5) }

  // ---------------------------------------------------------------------------
  // 1. CELADON — Slow drifting pale ink mist wisps (GPU animated)
  // ---------------------------------------------------------------------------
  const INK_COUNT = 100
  const inkPos = new Float32Array(INK_COUNT * 3)
  const inkMeta = new Float32Array(INK_COUNT * 3) // [speedY, phase, sizeScale]
  for (let i = 0; i < INK_COUNT; i++) {
    const r = 1.9 + seededRand(i, 1) * 5.4
    const theta = seededRand(i, 2) * Math.PI * 2
    inkPos[i * 3] = Math.cos(theta) * r
    inkPos[i * 3 + 1] = -3.4 + seededRand(i, 3) * 7.2
    inkPos[i * 3 + 2] = Math.sin(theta) * r
    inkMeta[i * 3] = 0.05 + seededRand(i, 5) * 0.09
    inkMeta[i * 3 + 1] = seededRand(i, 6) * Math.PI * 2
    inkMeta[i * 3 + 2] = 0.7 + seededRand(i, 7) * 0.75
  }
  const inkGeo = new THREE.BufferGeometry()
  inkGeo.setAttribute('position', new THREE.BufferAttribute(inkPos, 3))
  inkGeo.setAttribute('aMeta', new THREE.BufferAttribute(inkMeta, 3))
  const inkOpacity = { value: 0.42 }
  const inkMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedTime,
      uDpr: sharedDpr,
      uOpacity: inkOpacity,
      uMap: { value: textures.inkMistSprite },
      uColor: { value: new THREE.Color('#425A55') },
    },
    vertexShader: `
      attribute vec3 aMeta;
      uniform float uTime;
      uniform float uDpr;
      void main() {
        vec3 p = position;
        float phase = aMeta.y;
        p.y = mod(p.y + uTime * aMeta.x + 3.6, 7.2) - 3.6;
        p.x += sin(uTime * 0.24 + phase) * 0.45 + cos(uTime * 0.14 + phase) * 0.2;
        p.z += cos(uTime * 0.21 + phase) * 0.45;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((210.0 * aMeta.z * uDpr) / max(1.5, -mv.z), 4.0, 92.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        if (tex.a < 0.01) discard;
        gl_FragColor = vec4(uColor, tex.a * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
  })
  const inkPoints = new THREE.Points(inkGeo, inkMat)
  inkPoints.frustumCulled = false
  group.add(inkPoints)

  // ---------------------------------------------------------------------------
  // 2. MERCURY — Weightless orbiting mirror-chrome droplets (InstancedMesh)
  // ---------------------------------------------------------------------------
  const ORB_COUNT = 34
  const orbGeo = new THREE.IcosahedronGeometry(1, 2)
  const orbMesh = new THREE.InstancedMesh(orbGeo, mercuryDropletMat, ORB_COUNT)
  orbMesh.frustumCulled = false
  const orbSeeds: OrbSeed[] = []
  for (let i = 0; i < ORB_COUNT; i++) {
    orbSeeds.push({
      radius: 2.15 + seededRand(i, 11) * 2.75,
      angle: seededRand(i, 12) * Math.PI * 2,
      speed: (seededRand(i, 13) > 0.5 ? 1 : -1) * (0.08 + seededRand(i, 14) * 0.16),
      yBase: -1.7 + seededRand(i, 15) * 4.0,
      yAmp: 0.16 + seededRand(i, 16) * 0.3,
      yFreq: 0.45 + seededRand(i, 17) * 0.6,
      phase: seededRand(i, 18) * Math.PI * 2,
      scale: 0.032 + Math.pow(seededRand(i, 19), 2.0) * 0.085,
    })
  }
  group.add(orbMesh)

  // ---------------------------------------------------------------------------
  // 3. TELEMETRY — Ambient cyber coordinate data motes (GPU orbiting)
  // ---------------------------------------------------------------------------
  const TELE_COUNT = 160
  const teleOrbit = new Float32Array(TELE_COUNT * 3) // [radius, initAngle, speed]
  const teleYData = new Float32Array(TELE_COUNT * 3) // [yBase, yAmp, phase]
  const teleDummyPos = new Float32Array(TELE_COUNT * 3)
  for (let i = 0; i < TELE_COUNT; i++) {
    const r = 1.9 + seededRand(i, 21) * 3.9
    const angle = seededRand(i, 22) * Math.PI * 2
    const yBase = -2.4 + seededRand(i, 23) * 5.5
    teleOrbit[i * 3] = r
    teleOrbit[i * 3 + 1] = angle
    teleOrbit[i * 3 + 2] = (0.04 + seededRand(i, 24) * 0.09) * (i % 3 === 0 ? -1 : 1)
    teleYData[i * 3] = yBase
    teleYData[i * 3 + 1] = 0.12 + seededRand(i, 25) * 0.24
    teleYData[i * 3 + 2] = seededRand(i, 27) * Math.PI * 2
    teleDummyPos[i * 3] = Math.cos(angle) * r
    teleDummyPos[i * 3 + 1] = yBase
    teleDummyPos[i * 3 + 2] = Math.sin(angle) * r
  }
  const teleGeo = new THREE.BufferGeometry()
  teleGeo.setAttribute('position', new THREE.BufferAttribute(teleDummyPos, 3))
  teleGeo.setAttribute('aOrbit', new THREE.BufferAttribute(teleOrbit, 3))
  teleGeo.setAttribute('aYData', new THREE.BufferAttribute(teleYData, 3))
  const teleOpacity = { value: 0 }
  const teleMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedTime,
      uDpr: sharedDpr,
      uOpacity: teleOpacity,
      uMap: { value: textures.telemetryDotSprite },
      uColor: { value: new THREE.Color('#6CEBFF') },
    },
    vertexShader: `
      attribute vec3 aOrbit;
      attribute vec3 aYData;
      uniform float uTime;
      uniform float uDpr;
      void main() {
        float a = aOrbit.y + uTime * aOrbit.z;
        vec3 p = vec3(
          cos(a) * aOrbit.x,
          aYData.x + sin(uTime * 0.72 + aYData.z) * aYData.y,
          sin(a) * aOrbit.x
        );
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((24.0 * uDpr) / max(1.5, -mv.z), 1.8, 12.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        if (tex.a < 0.01) discard;
        gl_FragColor = vec4(uColor, tex.a * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const telePoints = new THREE.Points(teleGeo, teleMat)
  telePoints.frustumCulled = false
  group.add(telePoints)

  // ---------------------------------------------------------------------------
  // 4. PRISM — Soft dreamy chromatic optical Bokeh orbs (GPU animated)
  // ---------------------------------------------------------------------------
  const BOKEH_COUNT = 92
  const bokehPos = new Float32Array(BOKEH_COUNT * 3)
  const bokehCol = new Float32Array(BOKEH_COUNT * 3)
  const bokehMeta = new Float32Array(BOKEH_COUNT * 3) // [phase, sizeScale, speed]
  const bokehPalette = [
    new THREE.Color('#42E0FF'),
    new THREE.Color('#B272FF'),
    new THREE.Color('#FFCA6E'),
    new THREE.Color('#C8E4FF'),
  ]
  for (let i = 0; i < BOKEH_COUNT; i++) {
    const r = 2.4 + seededRand(i, 31) * 5.6
    const angle = seededRand(i, 32) * Math.PI * 2
    bokehPos[i * 3] = Math.cos(angle) * r
    bokehPos[i * 3 + 1] = -2.8 + seededRand(i, 33) * 6.2
    bokehPos[i * 3 + 2] = Math.sin(angle) * r

    const col = bokehPalette[i % bokehPalette.length]
    bokehCol[i * 3] = col.r
    bokehCol[i * 3 + 1] = col.g
    bokehCol[i * 3 + 2] = col.b

    bokehMeta[i * 3] = seededRand(i, 36) * Math.PI * 2
    bokehMeta[i * 3 + 1] = 0.55 + Math.pow(seededRand(i, 37), 1.6) * 1.15
    bokehMeta[i * 3 + 2] = 0.2 + seededRand(i, 38) * 0.25
  }
  const bokehGeo = new THREE.BufferGeometry()
  bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPos, 3))
  bokehGeo.setAttribute('aColor', new THREE.BufferAttribute(bokehCol, 3))
  bokehGeo.setAttribute('aMeta', new THREE.BufferAttribute(bokehMeta, 3))
  const bokehOpacity = { value: 0 }
  const bokehMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedTime,
      uDpr: sharedDpr,
      uOpacity: bokehOpacity,
      uMap: { value: textures.bokehSprite },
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
        float ph = aMeta.x;
        float sp = aMeta.z;
        vTwinkle = 0.65 + 0.35 * sin(uTime * (0.9 + sp) + ph);
        vec3 p = position;
        p.x += sin(uTime * sp + ph) * 0.42;
        p.y += cos(uTime * (sp * 0.85) + ph * 1.3) * 0.36;
        p.z += sin(uTime * (sp * 0.78) - ph) * 0.42;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((120.0 * aMeta.y * uDpr) / max(1.8, -mv.z), 6.0, 54.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        if (tex.a < 0.01) discard;
        gl_FragColor = vec4(vColor, tex.a * uOpacity * vTwinkle);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const bokehPoints = new THREE.Points(bokehGeo, bokehMat)
  bokehPoints.frustumCulled = false
  group.add(bokehPoints)

  // ---------------------------------------------------------------------------
  // 5. MAGMA & CHIMERA — Continuously rising incandescent volcanic embers (GPU)
  // ---------------------------------------------------------------------------
  const EMBER_COUNT = 160
  const emberPos = new Float32Array(EMBER_COUNT * 3)
  const emberCol = new Float32Array(EMBER_COUNT * 3)
  const emberMeta = new Float32Array(EMBER_COUNT * 4) // [speed, swayAmp, swayFreq, phase]
  const emberHot = new THREE.Color('#FFE09A')
  const emberMid = new THREE.Color('#FF6A1A')
  const emberCool = new THREE.Color('#C4240A')
  const tmpCol = new THREE.Color()

  for (let i = 0; i < EMBER_COUNT; i++) {
    const r = 0.6 + Math.pow(seededRand(i, 41), 0.75) * 3.9
    const angle = seededRand(i, 42) * Math.PI * 2
    emberPos[i * 3] = Math.cos(angle) * r
    emberPos[i * 3 + 1] = -3.8 + seededRand(i, 43) * 8.0
    emberPos[i * 3 + 2] = Math.sin(angle) * r

    const heat = seededRand(i, 44)
    tmpCol.copy(heat > 0.65 ? emberHot : heat > 0.25 ? emberMid : emberCool)
    emberCol[i * 3] = tmpCol.r
    emberCol[i * 3 + 1] = tmpCol.g
    emberCol[i * 3 + 2] = tmpCol.b

    emberMeta[i * 4] = 0.34 + seededRand(i, 45) * 0.58
    emberMeta[i * 4 + 1] = 0.14 + seededRand(i, 46) * 0.3
    emberMeta[i * 4 + 2] = 0.8 + seededRand(i, 47) * 1.35
    emberMeta[i * 4 + 3] = seededRand(i, 48) * Math.PI * 2
  }
  const emberGeo = new THREE.BufferGeometry()
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3))
  emberGeo.setAttribute('aColor', new THREE.BufferAttribute(emberCol, 3))
  emberGeo.setAttribute('aMeta', new THREE.BufferAttribute(emberMeta, 4))
  const emberOpacity = { value: 0 }
  const emberMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedTime,
      uDpr: sharedDpr,
      uOpacity: emberOpacity,
      uMap: { value: textures.emberSprite },
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute vec4 aMeta;
      uniform float uTime;
      uniform float uDpr;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        vColor = aColor;
        float speed = aMeta.x;
        float swayAmp = aMeta.y;
        float swayFreq = aMeta.z;
        float phase = aMeta.w;
        float y = mod(position.y + uTime * speed + 3.8, 8.0) - 3.8;
        float hNorm = (y + 3.8) / 8.0;
        vFade = smoothstep(0.0, 0.12, hNorm) * (1.0 - smoothstep(0.78, 1.0, hNorm));
        float swirl = uTime * swayFreq + phase;
        vec3 p = vec3(
          position.x + sin(swirl) * swayAmp * (0.5 + hNorm),
          y,
          position.z + cos(swirl * 0.85) * swayAmp * (0.5 + hNorm)
        );
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((42.0 * (0.65 + 0.55 * fract(phase)) * uDpr) / max(1.5, -mv.z), 2.2, 16.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        if (tex.a < 0.01) discard;
        gl_FragColor = vec4(vColor, tex.a * uOpacity * vFade);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const emberPoints = new THREE.Points(emberGeo, emberMat)
  emberPoints.frustumCulled = false
  group.add(emberPoints)

  // Reusable dummy for InstancedMesh mercury orbs (only 34 tiny matrices!)
  const dummy = new THREE.Object3D()

  const update = (dt: number, elapsed: number, styleId: StyleId): void => {
    const target = MODE_PARTICLE_WEIGHTS[styleId]
    const k = 1 - Math.exp(-dt * 4.2)

    sharedTime.value = elapsed
    weights.inkMist += (target.inkMist - weights.inkMist) * k
    weights.mercuryOrbs += (target.mercuryOrbs - weights.mercuryOrbs) * k
    weights.telemetryAmbient += (target.telemetryAmbient - weights.telemetryAmbient) * k
    weights.prismBokeh += (target.prismBokeh - weights.prismBokeh) * k
    weights.magmaEmbers += (target.magmaEmbers - weights.magmaEmbers) * k

    inkPoints.visible = weights.inkMist > 0.005
    if (inkPoints.visible) {
      inkOpacity.value = weights.inkMist * 0.42
    }

    orbMesh.visible = weights.mercuryOrbs > 0.005
    if (orbMesh.visible) {
      for (let i = 0; i < ORB_COUNT; i++) {
        const s = orbSeeds[i]
        const a = s.angle + elapsed * s.speed
        const r = s.radius + Math.sin(elapsed * 0.55 + s.phase) * 0.14
        const y = s.yBase + Math.sin(elapsed * s.yFreq + s.phase) * s.yAmp
        const pulseScale = s.scale * weights.mercuryOrbs * (0.88 + 0.14 * Math.sin(elapsed * 1.4 + s.phase))
        dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r)
        dummy.scale.setScalar(Math.max(0.0001, pulseScale))
        dummy.updateMatrix()
        orbMesh.setMatrixAt(i, dummy.matrix)
      }
      orbMesh.instanceMatrix.needsUpdate = true
    }

    telePoints.visible = weights.telemetryAmbient > 0.005
    if (telePoints.visible) {
      teleOpacity.value = weights.telemetryAmbient * 0.74
    }

    bokehPoints.visible = weights.prismBokeh > 0.005
    if (bokehPoints.visible) {
      bokehOpacity.value = weights.prismBokeh * 0.42
    }

    emberPoints.visible = weights.magmaEmbers > 0.005
    if (emberPoints.visible) {
      emberOpacity.value = weights.magmaEmbers * (0.84 + 0.1 * Math.sin(elapsed * 4.2))
    }
  }

  const setPixelRatio = (dpr: number): void => {
    sharedDpr.value = dpr
  }

  const getActiveCount = (styleId: StyleId, surfaceCloudCount: number): number => {
    switch (styleId) {
      case 'celadon':
        return INK_COUNT
      case 'mercury':
        return ORB_COUNT
      case 'telemetry':
        return TELE_COUNT + surfaceCloudCount
      case 'prism':
        return BOKEH_COUNT
      case 'magma':
        return EMBER_COUNT
      case 'chimera':
        return EMBER_COUNT + TELE_COUNT + ORB_COUNT + surfaceCloudCount
    }
  }

  const dispose = (): void => {
    inkGeo.dispose()
    inkMat.dispose()
    orbGeo.dispose()
    teleGeo.dispose()
    teleMat.dispose()
    bokehGeo.dispose()
    bokehMat.dispose()
    emberGeo.dispose()
    emberMat.dispose()
  }

  return {
    group,
    update,
    setPixelRatio,
    getActiveCount,
    dispose,
  }
}
