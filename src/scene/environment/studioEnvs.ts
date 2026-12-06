import * as THREE from 'three'

export interface StudioEnvironments {
  celadonEnv: THREE.Texture
  mercuryEnv: THREE.Texture
  prismEnv: THREE.Texture
  darkStudioEnv: THREE.Texture
  dispose: () => void
}

function addSoftbox(
  scene: THREE.Scene,
  color: number,
  intensity: number,
  width: number,
  height: number,
  pos: [number, number, number],
  lookAt: [number, number, number] = [0, 0, 0],
): void {
  const geo = new THREE.PlaneGeometry(width, height)
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(intensity),
    side: THREE.DoubleSide,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(pos[0], pos[1], pos[2])
  mesh.lookAt(lookAt[0], lookAt[1], lookAt[2])
  scene.add(mesh)
}

function disposeTempScene(scene: THREE.Scene): void {
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose()
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) m.dispose()
      } else {
        obj.material.dispose()
      }
    }
  })
}

function generateCeladonStudio(pmrem: THREE.PMREMGenerator): THREE.WebGLRenderTarget {
  const studio = new THREE.Scene()
  studio.background = new THREE.Color(0xe6e1d8)

  addSoftbox(studio, 0xfffcf5, 1.55, 16, 16, [0, 12, 0])
  addSoftbox(studio, 0xfff3e0, 1.25, 10, 13, [11, 4, 8])
  addSoftbox(studio, 0xcbe3dc, 1.15, 11, 11, [-11, 5, -7])
  addSoftbox(studio, 0xd4cdc0, 0.72, 18, 18, [0, -10, 0])
  addSoftbox(studio, 0xffffff, 1.75, 2.0, 11, [-6, 6, 10])

  const target = pmrem.fromScene(studio, 0.045, 0.1, 100, { size: 128 })
  disposeTempScene(studio)
  return target
}

/**
 * Luxury Swiss-watch dark-graphite & crisp-silver metal photography studio for 02 // MERCURY:
 * Deep graphite gradient dome + sculpted narrow softboxes + wider matte-black negative-fill flags
 * carving high-contrast liquid titanium-chrome ribbons without overall white blowout.
 */
function generateMercuryStudio(pmrem: THREE.PMREMGenerator): THREE.WebGLRenderTarget {
  const studio = new THREE.Scene()
  studio.background = new THREE.Color(0x1c2330)

  // Deep metallic gradient dome (zenith #8A99B0 cool silver-gray -> horizon #2C3545 graphite -> floor #0B0F17)
  const domeGeo = new THREE.SphereGeometry(20, 32, 20)
  const domeMat = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vPos;
      void main() {
        float y = vPos.y;
        vec3 topCol = vec3(0.541, 0.600, 0.690);     // #8A99B0 cool silver-gray
        vec3 midCol = vec3(0.173, 0.208, 0.271);     // #2C3545 deep graphite gray
        vec3 botCol = vec3(0.043, 0.059, 0.090);     // #0B0F17 obsidian metallic floor
        vec3 col = y >= 0.0
          ? mix(midCol, topCol, smoothstep(0.0, 0.78, y))
          : mix(midCol, botCol, smoothstep(0.0, 0.85, -y));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  })
  studio.add(new THREE.Mesh(domeGeo, domeMat))

  // Sculpted, restrained commercial softboxes (width 12-16) for razor-sharp specular highlights
  addSoftbox(studio, 0xf4f8ff, 1.32, 16, 10.5, [0, 13, 3])
  addSoftbox(studio, 0xd8e8ff, 1.02, 14, 9.5, [12.5, 4.5, 6.5])
  addSoftbox(studio, 0xe8f1ff, 1.1, 13.5, 9.5, [-12.5, 4.0, 5.5])
  addSoftbox(studio, 0xcce0ff, 0.88, 13, 8.5, [0, 3.5, -13.5])
  addSoftbox(studio, 0xdfe9f8, 0.78, 12, 7.5, [2, -5.5, 12])

  // 4 wider matte obsidian negative-fill flags carving crisp liquid-silver contour lines
  addSoftbox(studio, 0x030406, 1.0, 5.2, 14.5, [10.5, 1.5, -6.5])
  addSoftbox(studio, 0x030406, 1.0, 5.0, 14.0, [-10.5, 1.0, -5.8])
  addSoftbox(studio, 0x030406, 1.0, 14.5, 3.6, [0, 7.5, 11.5])
  addSoftbox(studio, 0x030406, 1.0, 5.6, 12.5, [5.5, -2.5, 10.2])

  const target = pmrem.fromScene(studio, 0.026, 0.1, 100, { size: 256 })
  disposeTempScene(studio)
  return target
}

function generatePrismStudio(pmrem: THREE.PMREMGenerator): THREE.WebGLRenderTarget {
  const studio = new THREE.Scene()
  studio.background = new THREE.Color(0x070b18)

  addSoftbox(studio, 0xf2f7ff, 1.75, 10, 2.2, [0, 11.5, 2])
  addSoftbox(studio, 0x22e4ff, 2.15, 5.5, 12, [-11.5, 3, 5])
  addSoftbox(studio, 0xa248ff, 2.15, 5.5, 12, [11.5, 3.5, -4])
  addSoftbox(studio, 0xffb242, 1.95, 7.5, 4.2, [2, -5.5, 10.5])
  addSoftbox(studio, 0x5ea6ff, 1.45, 4.2, 10, [6, 5, 9.5])
  addSoftbox(studio, 0xe868cc, 1.25, 4.5, 7.0, [-7, -2, -10.5])

  const target = pmrem.fromScene(studio, 0.032, 0.1, 100, { size: 128 })
  disposeTempScene(studio)
  return target
}

/**
 * Dedicated isolated dark obsidian environment for 05 // MAGMA, 03 // TELEMETRY,
 * and dark anatomy elements so brightening Mercury never washes out volcanic basalt.
 */
function generateDarkStudio(pmrem: THREE.PMREMGenerator): THREE.WebGLRenderTarget {
  const studio = new THREE.Scene()
  studio.background = new THREE.Color(0x040508)

  addSoftbox(studio, 0x8ba4c8, 0.72, 10, 1.6, [0, 12, 2])
  addSoftbox(studio, 0x6280a6, 0.55, 2.2, 11, [11.5, 2.5, 5])
  addSoftbox(studio, 0x527498, 0.5, 2.0, 11, [-11.5, 2.0, -4])
  addSoftbox(studio, 0x6a3c2a, 0.48, 8, 2.4, [0, -8, 6])

  const target = pmrem.fromScene(studio, 0.04, 0.1, 100, { size: 128 })
  disposeTempScene(studio)
  return target
}

export function createStudioEnvironments(renderer: THREE.WebGLRenderer): StudioEnvironments {
  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()

  const celadonRT = generateCeladonStudio(pmrem)
  const mercuryRT = generateMercuryStudio(pmrem)
  const prismRT = generatePrismStudio(pmrem)
  const darkRT = generateDarkStudio(pmrem)

  pmrem.dispose()

  return {
    celadonEnv: celadonRT.texture,
    mercuryEnv: mercuryRT.texture,
    prismEnv: prismRT.texture,
    darkStudioEnv: darkRT.texture,
    dispose: () => {
      celadonRT.dispose()
      mercuryRT.dispose()
      prismRT.dispose()
      darkRT.dispose()
    },
  }
}
