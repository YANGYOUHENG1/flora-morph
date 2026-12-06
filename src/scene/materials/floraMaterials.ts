import * as THREE from 'three'
import type { MaterialArchetype } from '../../types/flora'
import type { StudioEnvironments } from '../environment/studioEnvs'
import type { ProceduralTexturePack } from '../textures/proceduralTextures'

export const PETAL_COUNT = 40

export interface FloraMaterialUniforms {
  uTime: { value: number }
  uMercuryWaveAmp: { value: number }
  uWireframeOpacity: { value: number }
  uPointCloudOpacity: { value: number }
  uPolarRingOpacity: { value: number }
  uScanIntensity: { value: number }
  uPixelRatio: { value: number }
  uPetalFlash: { value: Float32Array }
  uFlashColor: { value: THREE.Color }
  // Phase Erosion (Mode 2) shared uniforms
  uPhaseActive: { value: number }
  uPhaseRadius: { value: number }
  uPhaseColor: { value: THREE.Color }
  uPhaseIsLight: { value: number }
  // Holographic Laser Slice (Mode 3) shared uniforms
  uScanActive: { value: number }
  uScanY: { value: number }
  uScanColor: { value: THREE.Color }
  uScanIsLight: { value: number }
}

export interface FloraMaterialLibrary {
  petals: Record<MaterialArchetype, THREE.MeshPhysicalMaterial>
  wireframe: THREE.ShaderMaterial
  pointCloud: THREE.ShaderMaterial
  polarRingOuter: THREE.LineBasicMaterial
  polarRingInner: THREE.LineBasicMaterial
  stem: THREE.MeshPhysicalMaterial
  calyx: THREE.MeshPhysicalMaterial
  anatomyWireframe: THREE.MeshBasicMaterial
  pistil: THREE.MeshPhysicalMaterial
  filament: THREE.MeshStandardMaterial
  anther: THREE.MeshStandardMaterial
  mercuryDroplet: THREE.MeshStandardMaterial
  uniforms: FloraMaterialUniforms
  dispose: () => void
}

export function createFloraMaterials(
  textures: ProceduralTexturePack,
  envs: StudioEnvironments,
): FloraMaterialLibrary {
  const uniforms: FloraMaterialUniforms = {
    uTime: { value: 0 },
    uMercuryWaveAmp: { value: 0 },
    uWireframeOpacity: { value: 0 },
    uPointCloudOpacity: { value: 0 },
    uPolarRingOpacity: { value: 0 },
    uScanIntensity: { value: 1 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
    uPetalFlash: { value: new Float32Array(PETAL_COUNT) },
    uFlashColor: { value: new THREE.Color('#BFA46E') },
    uPhaseActive: { value: 0 },
    uPhaseRadius: { value: 0 },
    uPhaseColor: { value: new THREE.Color('#FF8C3B') },
    uPhaseIsLight: { value: 0 },
    uScanActive: { value: 0 },
    uScanY: { value: -2.0 },
    uScanColor: { value: new THREE.Color('#5CE8FF') },
    uScanIsLight: { value: 0 },
  }

  // Shared GLSL snippets across all 5 petal shaders (zero extra draw calls!)
  const VERT_MORPH_DECL = `
        uniform float uPetalFlash[${PETAL_COUNT}];
        attribute float aPetalIdx;
        varying float vPetalFlash;
        varying vec3 vMorphWorldPos;`

  const VERT_FLASH_ASSIGN = `
        int pFlashIdx = clamp(int(aPetalIdx + 0.5), 0, ${PETAL_COUNT - 1});
        vPetalFlash = uPetalFlash[pFlashIdx];`

  const VERT_WORLDPOS_ASSIGN = `
        vMorphWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`

  const FRAG_MORPH_DECL = `
        uniform vec3 uFlashColor;
        uniform float uPhaseActive;
        uniform float uPhaseRadius;
        uniform vec3 uPhaseColor;
        uniform float uPhaseIsLight;
        uniform float uScanActive;
        uniform float uScanY;
        uniform vec3 uScanColor;
        uniform float uScanIsLight;
        varying float vPetalFlash;
        varying vec3 vMorphWorldPos;`

  // Shared HDR Phase-Erosion & Laser-Slice boundary injection (with Celadon ink-gold light adaptation)
  const FRAG_MORPH_FX = `
        if (uPhaseActive > 0.005) {
          float pNoise = 0.16 * sin(vMorphWorldPos.x * 4.5 + uTime * 3.0) * cos(vMorphWorldPos.z * 4.5 - uTime * 2.5);
          float pDist = length(vMorphWorldPos - vec3(0.0, 0.55, 0.0)) + pNoise;
          float pBand = exp(-pow((pDist - uPhaseRadius) * 8.5, 2.0));
          if (uPhaseIsLight > 0.5) {
            outgoingLight = mix(outgoingLight, vec3(0.10, 0.25, 0.22), clamp(pBand * uPhaseActive * 0.65, 0.0, 0.85));
            outgoingLight += vec3(0.85, 0.68, 0.32) * pBand * uPhaseActive * 0.9;
          } else {
            outgoingLight += uPhaseColor * pBand * uPhaseActive * 4.2;
          }
        }
        if (uScanActive > 0.005) {
          float sBand = exp(-pow((vMorphWorldPos.y - uScanY) * 14.0, 2.0));
          if (uScanIsLight > 0.5) {
            outgoingLight = mix(outgoingLight, vec3(0.06, 0.18, 0.16), clamp(sBand * uScanActive * 0.72, 0.0, 0.85));
            outgoingLight += vec3(0.82, 0.66, 0.32) * sBand * uScanActive * 0.62;
          } else {
            outgoingLight += uScanColor * sBand * uScanActive * 4.6;
          }
        }`

  const bindMorphUniforms = (shader: THREE.WebGLProgramParametersWithUniforms): void => {
    shader.uniforms.uTime = uniforms.uTime
    shader.uniforms.uPetalFlash = uniforms.uPetalFlash
    shader.uniforms.uFlashColor = uniforms.uFlashColor
    shader.uniforms.uPhaseActive = uniforms.uPhaseActive
    shader.uniforms.uPhaseRadius = uniforms.uPhaseRadius
    shader.uniforms.uPhaseColor = uniforms.uPhaseColor
    shader.uniforms.uPhaseIsLight = uniforms.uPhaseIsLight
    shader.uniforms.uScanActive = uniforms.uScanActive
    shader.uniforms.uScanY = uniforms.uScanY
    shader.uniforms.uScanColor = uniforms.uScanColor
    shader.uniforms.uScanIsLight = uniforms.uScanIsLight
  }

  // ---------------------------------------------------------------------------
  // 01 // CELADON — Deepened Song Ru-ware jade porcelain + stronger Fresnel ink rim
  // ---------------------------------------------------------------------------
  const celadon = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#DCEAE3'),
    map: textures.celadonMap,
    roughnessMap: textures.celadonRoughnessMap,
    bumpMap: textures.celadonBumpMap,
    bumpScale: 0.022,
    roughness: 0.22,
    metalness: 0.03,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
    sheen: 0.5,
    sheenRoughness: 0.36,
    sheenColor: new THREE.Color('#6A988B'),
    envMap: envs.celadonEnv,
    envMapIntensity: 0.92,
    side: THREE.DoubleSide,
  })
  celadon.customProgramCacheKey = () => 'flora-celadon-fresnel-v7'
  celadon.onBeforeCompile = (shader) => {
    bindMorphUniforms(shader)

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aPetalV;
        varying float vCeladonPetalV;
        ${VERT_MORPH_DECL}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vCeladonPetalV = aPetalV;
        ${VERT_FLASH_ASSIGN}`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        ${VERT_WORLDPOS_ASSIGN}`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying float vCeladonPetalV;
        ${FRAG_MORPH_DECL}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        vec3 celViewDir = normalize(vViewPosition + vec3(0.0, 0.0, 1e-6));
        float celNdv = clamp(abs(dot(normalize(normal + vec3(0.0, 0.0, 1e-6)), celViewDir)), 0.0, 1.0);
        float celFresnel = pow(max(1.0 - celNdv, 0.0001), 1.85);
        // Sculpted root-to-tip celadon jade depth so petals float cleanly off #F2EFE9 paper
        float rootDepth = mix(0.80, 1.02, smoothstep(0.0, 0.56, vCeladonPetalV));
        outgoingLight *= rootDepth;
        // Enhanced Song ink-celadon Fresnel contour
        vec3 inkWash = vec3(0.055, 0.15, 0.145);
        float rimStrength = clamp(celFresnel * (0.55 + 0.34 * smoothstep(0.12, 0.94, vCeladonPetalV)), 0.0, 0.88);
        outgoingLight = mix(outgoingLight, inkWash, rimStrength);
        // Luminous kintsugi golden morph rim shimmer (1.8x boost)
        outgoingLight += uFlashColor * vPetalFlash * (0.62 + 1.3 * celFresnel);
        ${FRAG_MORPH_FX}
        outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(8.5));
        #include <opaque_fragment>`,
      )
  }

  // ---------------------------------------------------------------------------
  // 02 // MERCURY — Deep-graphite & sharp liquid titanium-chrome reflections
  // ---------------------------------------------------------------------------
  const mercury = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#C2CDDC'),
    metalness: 1.0,
    roughness: 0.085,
    envMap: envs.mercuryEnv,
    envMapIntensity: 0.94,
    side: THREE.DoubleSide,
  })
  mercury.customProgramCacheKey = () => 'flora-mercury-wave-v8'
  mercury.onBeforeCompile = (shader) => {
    bindMorphUniforms(shader)
    shader.uniforms.uMercuryWaveAmp = uniforms.uMercuryWaveAmp

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uMercuryWaveAmp;
        attribute float aPetalV;
        attribute float aEdgeMask;
        ${VERT_MORPH_DECL}`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        float mMaskN = smoothstep(0.06, 0.34, aPetalV) * uMercuryWaveAmp;
        float mPhase1 = position.y * 2.8 - uTime * 1.45 + position.x * 2.1;
        float mPhase2 = position.y * 4.4 + uTime * 1.1 - position.x * 3.2;
        float dWaveX = (cos(mPhase1) * 2.1 * 0.028 - cos(mPhase2) * 3.2 * 0.014) * mMaskN;
        float dWaveY = (cos(mPhase1) * 2.8 * 0.028 + cos(mPhase2) * 4.4 * 0.014) * mMaskN;
        objectNormal = normalize(objectNormal + vec3(-dWaveX * 1.8, -dWaveY * 1.6, 1e-5));`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float mMask = smoothstep(0.06, 0.34, aPetalV) * uMercuryWaveAmp;
        float mWave = (sin(position.y * 2.8 - uTime * 1.45 + position.x * 2.1) * 0.032 +
                       sin(position.y * 4.4 + uTime * 1.1 - position.x * 3.2) * 0.016) *
                      (0.55 + 0.45 * aEdgeMask);
        transformed += normalize(objectNormal + vec3(0.0, 0.0, 1e-5)) * (mWave * mMask);
        ${VERT_FLASH_ASSIGN}`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        ${VERT_WORLDPOS_ASSIGN}`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        ${FRAG_MORPH_DECL}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        vec3 mViewDir = normalize(vViewPosition + vec3(0.0, 0.0, 1e-6));
        float mNdv = clamp(abs(dot(normalize(normal + vec3(0.0, 0.0, 1e-6)), mViewDir)), 0.0, 1.0);
        float mRim = pow(max(1.0 - mNdv, 0.0001), 2.1);
        // Restrained cool-platinum Fresnel contour lift preserving deep dark-chrome contrast
        outgoingLight += vec3(0.75, 0.84, 0.96) * mRim * 0.13;
        outgoingLight += uFlashColor * vPetalFlash * (0.68 + 1.54 * mRim);
        ${FRAG_MORPH_FX}
        outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(8.5));
        #include <opaque_fragment>`,
      )
  }

  // ---------------------------------------------------------------------------
  // 03 // TELEMETRY — Occluding midnight inner core + radial cyan scan pulse
  // ---------------------------------------------------------------------------
  const telemetry = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#04131B'),
    emissive: new THREE.Color('#052534'),
    emissiveIntensity: 0.48,
    roughness: 0.28,
    metalness: 0.45,
    transparent: true,
    opacity: 0.84,
    depthWrite: true,
    envMap: envs.darkStudioEnv,
    envMapIntensity: 0.3,
    side: THREE.DoubleSide,
  })
  telemetry.customProgramCacheKey = () => 'flora-telemetry-scan-v7'
  telemetry.onBeforeCompile = (shader) => {
    bindMorphUniforms(shader)

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        ${VERT_MORPH_DECL}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${VERT_FLASH_ASSIGN}`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        ${VERT_WORLDPOS_ASSIGN}`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        ${FRAG_MORPH_DECL}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        float radialDist = length(vMorphWorldPos - vec3(0.0, 0.45, 0.0));
        float scanFront = fract(uTime * 0.24) * 3.2;
        float scanBand = exp(-pow((radialDist - scanFront) * 5.8, 2.0));
        float scanTrail = smoothstep(scanFront - 0.5, scanFront, radialDist) * (1.0 - smoothstep(scanFront, scanFront + 0.08, radialDist));
        vec3 tViewDir = normalize(vViewPosition + vec3(0.0, 0.0, 1e-6));
        float tNdv = clamp(abs(dot(normalize(normal + vec3(0.0, 0.0, 1e-6)), tViewDir)), 0.0, 1.0);
        float tFresnel = pow(max(1.0 - tNdv, 0.0001), 2.4);
        vec3 cyanGlow = vec3(0.14, 0.84, 1.0);
        outgoingLight += cyanGlow * (scanBand * 0.78 + scanTrail * 0.18 + tFresnel * 0.36);
        outgoingLight += uFlashColor * vPetalFlash * (0.82 + 1.62 * tFresnel);
        ${FRAG_MORPH_FX}
        outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(8.5));
        #include <opaque_fragment>`,
      )
  }

  // ---------------------------------------------------------------------------
  // 04 // PRISM — Crisp jewel-toned optical dispersion glass (zero white dead spots)
  // ---------------------------------------------------------------------------
  const prism = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#CDE4FF'),
    transmission: 0.82,
    ior: 1.5,
    thickness: 1.15,
    roughness: 0.085,
    metalness: 0.02,
    iridescence: 1.0,
    iridescenceIOR: 1.38,
    iridescenceThicknessRange: [190, 620],
    attenuationColor: new THREE.Color('#64A2FF'),
    attenuationDistance: 2.0,
    clearcoat: 0.82,
    clearcoatRoughness: 0.06,
    envMap: envs.prismEnv,
    envMapIntensity: 0.96,
    side: THREE.DoubleSide,
  })
  prism.customProgramCacheKey = () => 'flora-prism-dispersion-v7'
  prism.onBeforeCompile = (shader) => {
    bindMorphUniforms(shader)

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aPetalV;
        varying float vPrismPetalV;
        ${VERT_MORPH_DECL}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vPrismPetalV = aPetalV;
        ${VERT_FLASH_ASSIGN}`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        ${VERT_WORLDPOS_ASSIGN}`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying float vPrismPetalV;
        ${FRAG_MORPH_DECL}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        vec3 pViewDir = normalize(vViewPosition + vec3(0.0, 0.0, 1e-6));
        float pNdv = clamp(abs(dot(normalize(normal + vec3(0.0, 0.0, 1e-6)), pViewDir)), 0.0, 1.0);
        float pRim = pow(max(1.0 - pNdv, 0.0001), 2.5);
        float phase = pNdv * 5.2 + vPrismPetalV * 2.8;
        vec3 spectral = vec3(
          0.42 + 0.50 * cos(phase + 0.0),
          0.45 + 0.45 * cos(phase + 2.1),
          0.56 + 0.42 * cos(phase + 4.0)
        );
        outgoingLight += spectral * pRim * 0.28;
        outgoingLight += uFlashColor * vPetalFlash * (0.65 + 1.48 * pRim);
        ${FRAG_MORPH_FX}
        outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(8.5));
        #include <opaque_fragment>`,
      )
  }

  // ---------------------------------------------------------------------------
  // 05 // MAGMA — Charred basalt crust + incandescent breathing lava fissures
  // ---------------------------------------------------------------------------
  const magma = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#FFFFFF'),
    map: textures.magmaMap,
    roughnessMap: textures.magmaRoughnessMap,
    bumpMap: textures.magmaBumpMap,
    bumpScale: 0.068,
    emissive: new THREE.Color('#FF5B14'),
    emissiveMap: textures.magmaEmissiveMap,
    emissiveIntensity: 1.98,
    roughness: 0.92,
    metalness: 0.14,
    envMap: envs.darkStudioEnv,
    envMapIntensity: 0.24,
    side: THREE.DoubleSide,
  })
  magma.customProgramCacheKey = () => 'flora-magma-pulse-v7'
  magma.onBeforeCompile = (shader) => {
    bindMorphUniforms(shader)

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aPetalV;
        varying float vMagmaPetalV;
        ${VERT_MORPH_DECL}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vMagmaPetalV = aPetalV;
        ${VERT_FLASH_ASSIGN}`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        ${VERT_WORLDPOS_ASSIGN}`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying float vMagmaPetalV;
        ${FRAG_MORPH_DECL}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float breathPulse = 0.86 + 0.24 * sin(uTime * 1.9 - vMagmaPetalV * 3.8);
        float heartBoost = 0.95 + 0.35 * (1.0 - smoothstep(0.0, 0.55, vMagmaPetalV));
        totalEmissiveRadiance *= breathPulse * heartBoost;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        vec3 mgViewDir = normalize(vViewPosition + vec3(0.0, 0.0, 1e-6));
        float mgNdv = clamp(abs(dot(normalize(normal + vec3(0.0, 0.0, 1e-6)), mgViewDir)), 0.0, 1.0);
        float mgRim = pow(max(1.0 - mgNdv, 0.0001), 2.1);
        outgoingLight += uFlashColor * vPetalFlash * (0.76 + 1.72 * mgRim);
        ${FRAG_MORPH_FX}
        outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(8.5));
        #include <opaque_fragment>`,
      )
  }

  // ---------------------------------------------------------------------------
  // Precision Cyber Wireframe Overlay (NormalBlending + polygonOffset => zero flicker)
  // ---------------------------------------------------------------------------
  const wireframe = new THREE.ShaderMaterial({
    uniforms: {
      uTime: uniforms.uTime,
      uOpacity: uniforms.uWireframeOpacity,
      uScanIntensity: uniforms.uScanIntensity,
    },
    vertexShader: `
      attribute float aPetalV;
      varying float vPetalV;
      varying vec3 vWorldPos;
      void main() {
        vPetalV = aPetalV;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uScanIntensity;
      varying float vPetalV;
      varying vec3 vWorldPos;
      void main() {
        if (uOpacity <= 0.004) discard;
        float dist = length(vWorldPos - vec3(0.0, 0.45, 0.0));
        float scanFront = fract(uTime * 0.24) * 3.2;
        float scanWave = exp(-pow((dist - scanFront) * 5.6, 2.0)) * uScanIntensity;
        vec3 baseCol = mix(vec3(0.22, 0.76, 0.94), vec3(0.82, 0.97, 1.0), vPetalV * 0.38 + scanWave * 0.62);
        float alpha = uOpacity * (0.28 + 0.36 * smoothstep(0.12, 0.92, vPetalV) + scanWave * 0.72);
        gl_FragColor = vec4(baseCol * (0.95 + scanWave * 0.65), clamp(alpha, 0.0, 0.92));
      }
    `,
    wireframe: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    blending: THREE.NormalBlending,
  })

  // ---------------------------------------------------------------------------
  // Surface Sampled Glowing Point Cloud
  // ---------------------------------------------------------------------------
  const pointCloud = new THREE.ShaderMaterial({
    uniforms: {
      uTime: uniforms.uTime,
      uOpacity: uniforms.uPointCloudOpacity,
      uPixelRatio: uniforms.uPixelRatio,
    },
    vertexShader: `
      attribute float aPetalV;
      attribute float aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vScan;
      varying float vSeed;
      varying float vPetalV;
      void main() {
        vSeed = aSeed;
        vPetalV = aPetalV;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float dist = length(wp.xyz - vec3(0.0, 0.45, 0.0));
        float scanFront = fract(uTime * 0.24) * 3.2;
        vScan = exp(-pow((dist - scanFront) * 5.2, 2.0));
        vec4 mvPosition = viewMatrix * wp;
        float twinkle = 0.8 + 0.2 * sin(uTime * 2.6 + aSeed * 18.0);
        float baseSize = (7.2 + aSeed * 3.4 + vScan * 7.5) * twinkle * uPixelRatio;
        gl_PointSize = clamp(baseSize / max(1.4, -mvPosition.z), 1.3, 6.8);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying float vScan;
      varying float vSeed;
      varying float vPetalV;
      void main() {
        if (uOpacity <= 0.004) discard;
        vec2 uv = gl_PointCoord - vec2(0.5);
        float r = length(uv);
        if (r > 0.5) discard;
        float core = smoothstep(0.5, 0.08, r);
        vec3 col = mix(vec3(0.24, 0.84, 1.0), vec3(0.92, 0.99, 1.0), vScan * 0.72 + vSeed * 0.22);
        float alpha = core * uOpacity * (0.52 + vScan * 0.58 + vPetalV * 0.14);
        gl_FragColor = vec4(col * (0.9 + vScan * 0.65), clamp(alpha, 0.0, 0.95));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  })

  // ---------------------------------------------------------------------------
  // Polar Coordinate Measurement Rings (TELEMETRY & CHIMERA)
  // ---------------------------------------------------------------------------
  const polarRingOuter = new THREE.LineBasicMaterial({
    color: new THREE.Color('#66E4FF'),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })

  const polarRingInner = new THREE.LineBasicMaterial({
    color: new THREE.Color('#ACEEFF'),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })

  // ---------------------------------------------------------------------------
  // Botanical Stem, Receptacle, Calyx, Pistil, Stamens & Anthers
  // (No hardcoded envMap: dynamically inherits scene.environment per style!)
  // ---------------------------------------------------------------------------
  const stem = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#5B766B'),
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 0,
    bumpMap: textures.magmaBumpMap,
    bumpScale: 0,
    roughness: 0.32,
    metalness: 0.05,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.85,
  })

  const calyx = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#648074'),
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 0,
    bumpMap: textures.magmaBumpMap,
    bumpScale: 0,
    roughness: 0.32,
    metalness: 0.05,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.85,
    side: THREE.DoubleSide,
  })

  const anatomyWireframe = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#42DCFA'),
    wireframe: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })

  const pistil = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#D8C89B'),
    emissive: new THREE.Color('#B08F42'),
    emissiveIntensity: 0.22,
    roughness: 0.28,
    metalness: 0.18,
    envMapIntensity: 0.85,
  })

  const filament = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#E3D8BE'),
    emissive: new THREE.Color('#5A4C2C'),
    emissiveIntensity: 0.2,
    roughness: 0.32,
    metalness: 0.25,
  })

  const anther = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#F3D38C'),
    emissive: new THREE.Color('#E4AF48'),
    emissiveIntensity: 0.9,
    roughness: 0.24,
    metalness: 0.2,
  })

  const mercuryDroplet = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#C8D4E4'),
    metalness: 1.0,
    roughness: 0.085,
    envMap: envs.mercuryEnv,
    envMapIntensity: 0.96,
  })

  const allMaterials: THREE.Material[] = [
    celadon,
    mercury,
    telemetry,
    prism,
    magma,
    wireframe,
    pointCloud,
    polarRingOuter,
    polarRingInner,
    stem,
    calyx,
    anatomyWireframe,
    pistil,
    filament,
    anther,
    mercuryDroplet,
  ]

  return {
    petals: {
      celadon,
      mercury,
      telemetry,
      prism,
      magma,
    },
    wireframe,
    pointCloud,
    polarRingOuter,
    polarRingInner,
    stem,
    calyx,
    anatomyWireframe,
    pistil,
    filament,
    anther,
    mercuryDroplet,
    uniforms,
    dispose: () => {
      for (const m of allMaterials) {
        m.dispose()
      }
    },
  }
}
