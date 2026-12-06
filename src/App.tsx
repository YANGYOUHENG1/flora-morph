import { useCallback, useEffect, useRef, useState } from 'react'
import {
  FloraCanvas,
  type ChimeraShuffleRequest,
  type FloraCanvasHandle,
  type StyleTransitionRequest,
} from './components/FloraCanvas'
import { GalleryHud } from './components/GalleryHud'
import { FloraSoundEngine } from './scene/audio/floraAudio'
import {
  CHIMERA_SHUFFLE_MODES,
  MORPH_CYCLE_ORDER,
  STYLE_ORDER,
  STYLES,
  TRANSITION_FAMILY,
  TRANSITION_ORDER,
} from './scene/config/styles'
import type {
  FloraStats,
  StyleId,
  TransitionFamily,
  TransitionMode,
  TransitionSelection,
} from './types/flora'

const INITIAL_STATS: FloraStats = {
  vertices: 0,
  petals: 40,
  activeParticles: 100,
  chimeraSeed: 'CANONICAL',
  chimeraMixLabel: 'MGM 18 · MRC 09 · PRS 13',
}

const SHOWCASE_INTERVAL_SEC = 7.5
const SHOWCASE_RESUME_IDLE_MS = 6000
const CHIMERA_AUTO_SHUFFLE_SEC = 2.5
const TRANSITION_BADGE_MS = 2400

export function App() {
  const [activeStyle, setActiveStyle] = useState<StyleId>('celadon')
  const [transitionSelection, setTransitionSelection] = useState<TransitionSelection>('auto')
  const [transitionMode, setTransitionMode] = useState<TransitionMode>('orbital')
  const [transitionBadgeKey, setTransitionBadgeKey] = useState<number>(0)
  const [transitionBadgeVisible, setTransitionBadgeVisible] = useState<boolean>(false)
  const [styleRequest, setStyleRequest] = useState<StyleTransitionRequest>({
    trigger: 0,
    style: 'celadon',
    flyCamera: false,
    mode: 'orbital',
  })
  const [shuffleRequest, setShuffleRequest] = useState<ChimeraShuffleRequest>({
    nonce: 0,
    mode: 'orbital',
  })
  const [bloom, setBloom] = useState<number>(0.7)
  const [autoRotate, setAutoRotate] = useState<boolean>(true)
  const [showcaseActive, setShowcaseActive] = useState<boolean>(false)
  const [showcasePausedByUser, setShowcasePausedByUser] = useState<boolean>(false)
  const [zenMode, setZenMode] = useState<boolean>(false)
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false)
  const [soundVolume, setSoundVolume] = useState<number>(0.82)
  const [shutterFlashKey, setShutterFlashKey] = useState<number>(0)
  const [snapshotNotice, setSnapshotNotice] = useState<string | null>(null)
  const [stats, setStats] = useState<FloraStats>(INITIAL_STATS)

  const canvasHandleRef = useRef<FloraCanvasHandle | null>(null)
  const soundRef = useRef<FloraSoundEngine | null>(null)
  const showcaseBarRef = useRef<HTMLSpanElement | null>(null)
  const userTouchedBloomRef = useRef<boolean>(false)
  const resumeIdleTimerRef = useRef<number>(0)
  const snapshotToastTimerRef = useRef<number>(0)
  const transitionBadgeTimerRef = useRef<number>(0)

  // Family-Aware Anti-Repeat Shuffle-Bag across all 8 cinematic TransitionModes (4 motion families)
  const transitionPoolRef = useRef<TransitionMode[]>([...TRANSITION_ORDER])
  const lastTransitionModeRef = useRef<TransitionMode | null>(null)
  const lastTransitionFamilyRef = useRef<TransitionFamily | null>(null)

  // Independent anti-repeat mini Shuffle-Bag for 06 CHIMERA shuffle reassembly
  const chimeraBagRef = useRef<TransitionMode[]>([])
  const lastChimeraModeRef = useRef<TransitionMode | null>(null)

  // Live refs synced via useEffect (keeps Showcase rAF loop & callbacks stable)
  const activeStyleRef = useRef<StyleId>(activeStyle)
  useEffect(() => {
    activeStyleRef.current = activeStyle
  }, [activeStyle])

  const transitionSelectionRef = useRef<TransitionSelection>(transitionSelection)
  useEffect(() => {
    transitionSelectionRef.current = transitionSelection
  }, [transitionSelection])

  const soundEnabledRef = useRef<boolean>(soundEnabled)
  useEffect(() => {
    soundEnabledRef.current = soundEnabled
  }, [soundEnabled])

  const soundVolumeRef = useRef<number>(soundVolume)
  useEffect(() => {
    soundVolumeRef.current = soundVolume
  }, [soundVolume])

  const showcaseElapsedRef = useRef<number>(0)
  const chimeraShuffledThisSlotRef = useRef<boolean>(false)

  const showTransitionBadge = useCallback((mode: TransitionMode) => {
    setTransitionMode(mode)
    setTransitionBadgeKey((n) => n + 1)
    setTransitionBadgeVisible(true)
    window.clearTimeout(transitionBadgeTimerRef.current)
    transitionBadgeTimerRef.current = window.setTimeout(() => {
      setTransitionBadgeVisible(false)
    }, TRANSITION_BADGE_MS)
  }, [])

  /**
   * Family-Aware Anti-Repeat Shuffle-Bag:
   * - Respects manual single-mode lock when transitionSelection !== 'auto'.
   * - In 'auto', traverses all 8 modes without ever playing consecutive modes from the same
   *   motion family ('vortex' / 'sweep' / 'spatial' / 'poetic'), including across bag refills.
   */
  const drawNextTransitionMode = useCallback((): TransitionMode => {
    const locked = transitionSelectionRef.current
    if (locked !== 'auto') {
      lastTransitionModeRef.current = locked
      lastTransitionFamilyRef.current = TRANSITION_FAMILY[locked]
      return locked
    }

    let pool = transitionPoolRef.current
    if (pool.length === 0) {
      pool = [...TRANSITION_ORDER]
      transitionPoolRef.current = pool
    }

    const lastMode = lastTransitionModeRef.current
    const lastFamily = lastTransitionFamilyRef.current

    let candidates = pool.filter(
      (m) => TRANSITION_FAMILY[m] !== lastFamily && m !== lastMode,
    )
    if (candidates.length === 0) {
      pool = [...TRANSITION_ORDER]
      transitionPoolRef.current = pool
      candidates = pool.filter(
        (m) => TRANSITION_FAMILY[m] !== lastFamily && m !== lastMode,
      )
    }

    // Lookahead guarantee for 4×2 balanced families: when 3 items remain and one family
    // still holds 2 items, draw from that family now so the final 2 are distinct families.
    if (pool.length === 3) {
      const counts: Partial<Record<TransitionFamily, number>> = {}
      for (const m of pool) {
        const f = TRANSITION_FAMILY[m]
        counts[f] = (counts[f] ?? 0) + 1
      }
      const forced = candidates.filter((m) => (counts[TRANSITION_FAMILY[m]] ?? 0) >= 2)
      if (forced.length > 0) {
        candidates = forced
      }
    }

    const chosen = candidates[Math.floor(Math.random() * candidates.length)]
    const removeIdx = pool.indexOf(chosen)
    if (removeIdx >= 0) {
      pool.splice(removeIdx, 1)
    }
    lastTransitionModeRef.current = chosen
    lastTransitionFamilyRef.current = TRANSITION_FAMILY[chosen]
    return chosen
  }, [])

  /**
   * Dedicated anti-repeat mini Shuffle-Bag for 06 CHIMERA shuffle reassembly:
   * draws evenly across ['orbital', 'singularity', 'constellation', 'rift_fold'] in AUTO mode,
   * or honors the user's explicit single-mode MORPH lock.
   */
  const drawNextChimeraShuffleMode = useCallback((): TransitionMode => {
    const locked = transitionSelectionRef.current
    if (locked !== 'auto') {
      lastChimeraModeRef.current = locked
      return locked
    }

    let bag = chimeraBagRef.current
    if (bag.length === 0) {
      bag = [...CHIMERA_SHUFFLE_MODES]
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        const tmp = bag[i]
        bag[i] = bag[j]
        bag[j] = tmp
      }
      if (lastChimeraModeRef.current && bag[0] === lastChimeraModeRef.current) {
        const swapIdx = 1 + Math.floor(Math.random() * (bag.length - 1))
        const tmp = bag[0]
        bag[0] = bag[swapIdx]
        bag[swapIdx] = tmp
      }
      chimeraBagRef.current = bag
    }
    const next = bag.shift() as TransitionMode
    lastChimeraModeRef.current = next
    return next
  }, [])

  useEffect(() => {
    const audio = new FloraSoundEngine()
    audio.setVolume(soundVolumeRef.current)
    soundRef.current = audio
    return () => {
      audio.dispose()
      soundRef.current = null
      window.clearTimeout(resumeIdleTimerRef.current)
      window.clearTimeout(snapshotToastTimerRef.current)
      window.clearTimeout(transitionBadgeTimerRef.current)
    }
  }, [])

  const triggerStyle = useCallback(
    (nextStyle: StyleId, flyCamera: boolean) => {
      const nextMode = drawNextTransitionMode()
      setActiveStyle(nextStyle)
      setStyleRequest((prev) => ({
        trigger: prev.trigger + 1,
        style: nextStyle,
        flyCamera,
        mode: nextMode,
      }))
      showTransitionBadge(nextMode)

      showcaseElapsedRef.current = 0
      chimeraShuffledThisSlotRef.current = false
      // Co-source audio & 3D transition with the exact same TransitionMode
      soundRef.current?.playStyleTransition(nextStyle, nextMode)

      if (flyCamera && !userTouchedBloomRef.current) {
        const presetBloom = STYLES[nextStyle].cameraPreset.defaultBloom
        if (presetBloom !== undefined) {
          setBloom(presetBloom)
        }
      }
    },
    [drawNextTransitionMode, showTransitionBadge],
  )

  const handleManualSelectStyle = useCallback(
    (nextStyle: StyleId) => {
      if (nextStyle === activeStyleRef.current) {
        soundRef.current?.playUiClick(false)
        return
      }
      triggerStyle(nextStyle, showcaseActive && !showcasePausedByUser)
    },
    [showcaseActive, showcasePausedByUser, triggerStyle],
  )

  const handleCycleTransitionSelection = useCallback(() => {
    soundRef.current?.playUiClick(false)
    setTransitionSelection((prev) => {
      const idx = MORPH_CYCLE_ORDER.indexOf(prev)
      return MORPH_CYCLE_ORDER[(idx + 1) % MORPH_CYCLE_ORDER.length]
    })
  }, [])

  const handleBloomChange = useCallback((value: number) => {
    userTouchedBloomRef.current = true
    setBloom(value)
    soundRef.current?.playBloomTick(value)
  }, [])

  const handleToggleAutoRotate = useCallback(() => {
    soundRef.current?.playUiClick(false)
    setAutoRotate((prev) => !prev)
  }, [])

  const handleToggleShowcase = useCallback(() => {
    soundRef.current?.playUiClick(true)
    window.clearTimeout(resumeIdleTimerRef.current)
    setShowcaseActive((prev) => {
      const next = !prev
      if (next) {
        setShowcasePausedByUser(false)
        setAutoRotate(true)
        showcaseElapsedRef.current = 0
        chimeraShuffledThisSlotRef.current = false
        canvasHandleRef.current?.flyToStylePreset(activeStyleRef.current)
      } else {
        setShowcasePausedByUser(false)
      }
      return next
    })
  }, [])

  const handleToggleZen = useCallback(() => {
    soundRef.current?.playUiClick(false)
    setZenMode((prev) => !prev)
  }, [])

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev
      if (next && soundVolumeRef.current <= 0.01) {
        soundVolumeRef.current = 0.5
        setSoundVolume(0.5)
        soundRef.current?.setVolume(0.5)
      }
      soundEnabledRef.current = next
      soundRef.current?.setEnabled(next)
      return next
    })
  }, [])

  const handleSoundVolumeChange = useCallback((value: number) => {
    const clamped = Math.max(0, Math.min(1, Math.round(value * 100) / 100))
    soundVolumeRef.current = clamped
    setSoundVolume(clamped)
    soundRef.current?.setVolume(clamped)
    if (clamped > 0.01 && !soundEnabledRef.current) {
      soundEnabledRef.current = true
      setSoundEnabled(true)
      soundRef.current?.setEnabled(true)
    } else if (soundEnabledRef.current && clamped > 0.01) {
      soundRef.current?.playBloomTick(clamped)
    }
  }, [])

  const handleShuffleChimera = useCallback(() => {
    const shuffleMode = drawNextChimeraShuffleMode()
    if (activeStyleRef.current !== 'chimera') {
      setActiveStyle('chimera')
    }
    setShuffleRequest((prev) => ({
      nonce: prev.nonce + 1,
      mode: shuffleMode,
    }))
    showTransitionBadge(shuffleMode)
    // Co-source audio & 3D Chimera shuffle with the exact same drawn TransitionMode
    soundRef.current?.playShuffle(shuffleMode)
  }, [drawNextChimeraShuffleMode, showTransitionBadge])

  const handleSnapshot = useCallback(() => {
    const dataUrl = canvasHandleRef.current?.captureSnapshotDataUrl()
    if (!dataUrl) return

    const styleCode = STYLES[activeStyleRef.current].code
    const filename = `FLORA-MORPH-${styleCode}.png`

    const link = document.createElement('a')
    link.href = dataUrl
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    soundRef.current?.playShutter()
    setShutterFlashKey((k) => k + 1)
    setSnapshotNotice(filename)
    window.clearTimeout(snapshotToastTimerRef.current)
    snapshotToastTimerRef.current = window.setTimeout(() => {
      setSnapshotNotice(null)
    }, 2400)
  }, [])

  const handleUiHover = useCallback(() => {
    soundRef.current?.playUiHover()
  }, [])

  const handleStatsChange = useCallback((nextStats: FloraStats) => {
    setStats(nextStats)
  }, [])

  // Seamless manual takeover: immediately yield camera when user drags/zooms
  const handleUserCameraStart = useCallback(() => {
    window.clearTimeout(resumeIdleTimerRef.current)
    if (showcaseActive) {
      setShowcasePausedByUser(true)
    }
  }, [showcaseActive])

  // Gracefully resume Showcase after 6s of idle following user drag/scroll
  const handleUserCameraEnd = useCallback(() => {
    if (!showcaseActive) return
    window.clearTimeout(resumeIdleTimerRef.current)
    resumeIdleTimerRef.current = window.setTimeout(() => {
      setShowcasePausedByUser(false)
      showcaseElapsedRef.current = Math.min(showcaseElapsedRef.current, SHOWCASE_INTERVAL_SEC - 1.5)
    }, SHOWCASE_RESUME_IDLE_MS)
  }, [showcaseActive])

  // 7.5s Showcase rAF clock driving the 2px live progress filament (zero React 60fps re-renders)
  useEffect(() => {
    if (!showcaseActive || showcasePausedByUser) {
      return
    }

    let rafId = 0
    let lastNow = performance.now()

    const step = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000))
      lastNow = now
      showcaseElapsedRef.current += dt

      const progress = Math.min(1, showcaseElapsedRef.current / SHOWCASE_INTERVAL_SEC)
      if (showcaseBarRef.current) {
        showcaseBarRef.current.style.transform = `scaleX(${progress.toFixed(4)})`
      }

      // Auto-trigger Chimera Shuffle once at +2.5s when showcasing 06 // CHIMERA
      if (
        activeStyleRef.current === 'chimera' &&
        !chimeraShuffledThisSlotRef.current &&
        showcaseElapsedRef.current >= CHIMERA_AUTO_SHUFFLE_SEC
      ) {
        chimeraShuffledThisSlotRef.current = true
        handleShuffleChimera()
      }

      if (showcaseElapsedRef.current >= SHOWCASE_INTERVAL_SEC) {
        const curIdx = STYLE_ORDER.indexOf(activeStyleRef.current)
        const nextStyle = STYLE_ORDER[(curIdx + 1) % STYLE_ORDER.length]
        triggerStyle(nextStyle, true)
      }

      rafId = requestAnimationFrame(step)
    }

    rafId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafId)
  }, [showcaseActive, showcasePausedByUser, triggerStyle, handleShuffleChimera])

  // Global keyboard shortcuts (1-6, T, P, Space, H, S, M, -/+, [/], R)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return
      }
      if (e.key >= '1' && e.key <= '6') {
        const next = STYLE_ORDER[Number(e.key) - 1]
        if (next) handleManualSelectStyle(next)
      } else if (e.key === 't' || e.key === 'T') {
        handleCycleTransitionSelection()
      } else if (e.code === 'Space') {
        e.preventDefault()
        handleToggleAutoRotate()
      } else if (e.key === 'p' || e.key === 'P') {
        handleToggleShowcase()
      } else if (e.key === 'h' || e.key === 'H') {
        handleToggleZen()
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleSound()
      } else if (e.key === '[' || e.key === '-') {
        handleSoundVolumeChange(soundVolumeRef.current - 0.1)
      } else if (e.key === ']' || e.key === '=' || e.key === '+') {
        handleSoundVolumeChange(soundVolumeRef.current + 0.1)
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault()
        handleSnapshot()
      } else if ((e.key === 'r' || e.key === 'R') && activeStyleRef.current === 'chimera') {
        handleShuffleChimera()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    handleCycleTransitionSelection,
    handleManualSelectStyle,
    handleShuffleChimera,
    handleSnapshot,
    handleSoundVolumeChange,
    handleToggleAutoRotate,
    handleToggleShowcase,
    handleToggleSound,
    handleToggleZen,
  ])

  return (
    <main className="relative h-screen w-screen overflow-hidden">
      <FloraCanvas
        ref={canvasHandleRef}
        initialStyle="celadon"
        styleRequest={styleRequest}
        shuffleRequest={shuffleRequest}
        bloom={bloom}
        autoRotate={autoRotate}
        onStatsChange={handleStatsChange}
        onUserCameraStart={handleUserCameraStart}
        onUserCameraEnd={handleUserCameraEnd}
      />
      <GalleryHud
        activeStyle={activeStyle}
        transitionMode={transitionMode}
        transitionSelection={transitionSelection}
        transitionBadgeKey={transitionBadgeKey}
        transitionBadgeVisible={transitionBadgeVisible}
        bloom={bloom}
        autoRotate={autoRotate}
        showcaseActive={showcaseActive}
        showcasePausedByUser={showcasePausedByUser}
        zenMode={zenMode}
        soundEnabled={soundEnabled}
        soundVolume={soundVolume}
        stats={stats}
        shuffleCount={shuffleRequest.nonce}
        shutterFlashKey={shutterFlashKey}
        snapshotNotice={snapshotNotice}
        showcaseBarRef={showcaseBarRef}
        onSelectStyle={handleManualSelectStyle}
        onCycleTransitionSelection={handleCycleTransitionSelection}
        onBloomChange={handleBloomChange}
        onToggleAutoRotate={handleToggleAutoRotate}
        onToggleShowcase={handleToggleShowcase}
        onToggleZen={handleToggleZen}
        onToggleSound={handleToggleSound}
        onSoundVolumeChange={handleSoundVolumeChange}
        onShuffleChimera={handleShuffleChimera}
        onSnapshot={handleSnapshot}
        onUiHover={handleUiHover}
      />
    </main>
  )
}

export default App
