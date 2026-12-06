import { useEffect, useRef, useState, type RefObject } from 'react'
import { useTextScramble } from '../hooks/useTextScramble'
import { STYLE_ORDER, STYLES, TRANSITION_LABELS } from '../scene/config/styles'
import type { FloraStats, StyleId, TransitionMode, TransitionSelection } from '../types/flora'

interface GalleryHudProps {
  activeStyle: StyleId
  transitionMode: TransitionMode
  transitionSelection: TransitionSelection
  transitionBadgeKey: number
  transitionBadgeVisible: boolean
  bloom: number
  autoRotate: boolean
  showcaseActive: boolean
  showcasePausedByUser: boolean
  zenMode: boolean
  soundEnabled: boolean
  soundVolume: number
  stats: FloraStats
  shuffleCount: number
  shutterFlashKey: number
  snapshotNotice: string | null
  showcaseBarRef: RefObject<HTMLSpanElement | null>
  onSelectStyle: (style: StyleId) => void
  onCycleTransitionSelection: () => void
  onBloomChange: (value: number) => void
  onToggleAutoRotate: () => void
  onToggleShowcase: () => void
  onToggleZen: () => void
  onToggleSound: () => void
  onSoundVolumeChange: (value: number) => void
  onShuffleChimera: () => void
  onSnapshot: () => void
  onUiHover: () => void
}

const VERNIER_TICKS = Array.from({ length: 21 }, (_, idx) => idx)
const VOLUME_PRESETS = [25, 50, 80, 100] as const

export function GalleryHud({
  activeStyle,
  transitionMode,
  transitionSelection,
  transitionBadgeKey,
  transitionBadgeVisible,
  bloom,
  autoRotate,
  showcaseActive,
  showcasePausedByUser,
  zenMode,
  soundEnabled,
  soundVolume,
  stats,
  shuffleCount,
  shutterFlashKey,
  snapshotNotice,
  showcaseBarRef,
  onSelectStyle,
  onCycleTransitionSelection,
  onBloomChange,
  onToggleAutoRotate,
  onToggleShowcase,
  onToggleZen,
  onToggleSound,
  onSoundVolumeChange,
  onShuffleChimera,
  onSnapshot,
  onUiHover,
}: GalleryHudProps) {
  const [volumeOpen, setVolumeOpen] = useState(false)
  const volumeButtonRef = useRef<HTMLButtonElement | null>(null)
  const volumePopoverRef = useRef<HTMLDivElement | null>(null)
  const isVolumePanelOpen = volumeOpen && !zenMode

  useEffect(() => {
    if (!isVolumePanelOpen) return
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null
      if (
        target &&
        !volumePopoverRef.current?.contains(target) &&
        !volumeButtonRef.current?.contains(target)
      ) {
        setVolumeOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setVolumeOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isVolumePanelOpen])

  const styleDef = STYLES[activeStyle]
  const transitionLabel = TRANSITION_LABELS[transitionMode]
  const isMorphLocked = transitionSelection !== 'auto'
  const lockedLabel = isMorphLocked ? TRANSITION_LABELS[transitionSelection] : null
  const isLight = styleDef.isLight
  const activeIdx = STYLE_ORDER.indexOf(activeStyle)
  const bloomPercent = Math.round(bloom * 100)
  const volumePercent = Math.round(soundVolume * 100)
  const effectiveVolume = soundEnabled ? soundVolume : 0

  // Mechanical character-decode micro-animations (~380ms) on style/shuffle transitions
  const decodedHeader = useTextScramble(`${styleDef.index} // ${styleDef.code}`, 380)
  const decodedSpec = useTextScramble(
    activeStyle === 'chimera' ? `CHIMERA · ${stats.chimeraSeed}` : styleDef.materialSpec,
    380,
  )
  const decodedVertices = useTextScramble(stats.vertices.toLocaleString('en-US'), 340)
  const decodedParticles = useTextScramble(stats.activeParticles.toLocaleString('en-US'), 340)
  const decodedTransitionCode = useTextScramble(
    `${transitionLabel.index}/08 · ${transitionLabel.code}`,
    320,
  )

  const inkPrimary = isLight ? 'text-[#181818]' : 'text-[#F2F0EA]'
  const inkSecondary = isLight ? 'text-[#181818]/68' : 'text-[#F2F0EA]/68'
  const inkMuted = isLight ? 'text-[#181818]/48' : 'text-[#F2F0EA]/48'
  const hairlineBorder = isLight ? 'border-[#181818]/16' : 'border-[#F2F0EA]/16'
  const hairlineBg = isLight ? 'bg-[#181818]/18' : 'bg-[#F2F0EA]/18'
  const glassIsland = isLight
    ? 'bg-[#F6F3EC]/74 backdrop-blur-xl shadow-[0_8px_36px_rgba(24,24,24,0.06)]'
    : 'bg-[#090C12]/62 backdrop-blur-xl shadow-[0_12px_40px_rgba(0,0,0,0.38)]'
  const hoverTint = isLight ? 'hover:bg-[#181818]/[0.05]' : 'hover:bg-[#F2F0EA]/[0.06]'
  const activeTint = isLight ? 'bg-[#181818]/[0.06]' : 'bg-[#F2F0EA]/[0.08]'
  const reticleColor = isLight ? 'rgba(24, 24, 24, 0.2)' : 'rgba(242, 240, 234, 0.18)'
  const textDropShadow = isLight ? '' : '[text-shadow:0_2px_22px_rgba(0,0,0,0.62)]'

  return (
    <>
      {/* Dynamic Atmospheric Radial Vignette (Warm paper patina in Celadon / Deep depth in Dark) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[5] transition-opacity duration-700"
        style={{
          background: isLight
            ? 'radial-gradient(circle at 50% 48%, transparent 56%, rgba(162, 148, 126, 0.18) 100%)'
            : 'radial-gradient(circle at 50% 48%, transparent 52%, rgba(2, 4, 9, 0.52) 100%)',
        }}
      />

      {/* Camera Shutter Micro-Flash Veil on Wallpaper Export */}
      {shutterFlashKey > 0 && (
        <div
          key={shutterFlashKey}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-30 bg-white animate-shutter-veil"
        />
      )}

      {/* Four Viewport Corner Optical Viewfinder Reticles (18% opacity) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-[8] transition-opacity duration-500 ${
          zenMode ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {/* Top-Left Reticle */}
        <svg className="fixed top-4 left-4 w-6 h-6" viewBox="0 0 24 24" fill="none">
          <path d="M1 10V1H10" stroke={reticleColor} strokeWidth="1" />
          <path d="M10 10H14M12 8V12" stroke={reticleColor} strokeWidth="0.9" />
        </svg>
        {/* Top-Right Reticle */}
        <svg className="fixed top-4 right-4 w-6 h-6" viewBox="0 0 24 24" fill="none">
          <path d="M23 10V1H14" stroke={reticleColor} strokeWidth="1" />
          <path d="M10 10H14M12 8V12" stroke={reticleColor} strokeWidth="0.9" />
        </svg>
        {/* Bottom-Left Reticle */}
        <svg className="fixed bottom-4 left-4 w-6 h-6" viewBox="0 0 24 24" fill="none">
          <path d="M1 14V23H10" stroke={reticleColor} strokeWidth="1" />
          <path d="M10 14H14M12 12V16" stroke={reticleColor} strokeWidth="0.9" />
        </svg>
        {/* Bottom-Right Reticle */}
        <svg className="fixed bottom-4 right-4 w-6 h-6" viewBox="0 0 24 24" fill="none">
          <path d="M23 14V23H14" stroke={reticleColor} strokeWidth="1" />
          <path d="M10 14H14M12 12V16" stroke={reticleColor} strokeWidth="0.9" />
        </svg>
      </div>

      {/* MAIN MUSEUM HUD LAYER */}
      <div
        className={`pointer-events-none fixed inset-0 z-10 flex flex-col justify-between px-6 py-6 sm:px-9 sm:py-8 md:px-11 md:py-9 transition-colors duration-700 ${inkPrimary}`}
      >
        {/* TOP ROW: Editorial Title & Frameless Museum Wall Label */}
        <header className="flex items-start justify-between gap-8">
          {/* Top-Left Brand Mark (stays strictly single-line, subtly faint in Zen mode) */}
          <div
            className={`flex flex-col gap-2.5 shrink-0 transition-all duration-500 ${textDropShadow} ${
              zenMode ? 'opacity-22' : 'opacity-100'
            }`}
          >
            <h1 className="font-editorial text-[24px] sm:text-[32px] lg:text-[42px] font-light tracking-[0.2em] leading-none whitespace-nowrap">
              FLORA <span className="opacity-45 font-light">//</span> MORPH
            </h1>
            <div
              className={`flex items-center gap-3.5 transition-opacity duration-500 ${
                zenMode ? 'opacity-0' : 'opacity-100'
              }`}
            >
              <span className={`block h-px w-9 transition-colors duration-700 ${hairlineBg}`} />
              <p className={`font-technical text-[11.5px] sm:text-[12px] tracking-[0.2em] uppercase whitespace-nowrap ${inkSecondary}`}>
                PROCEDURAL BOTANICAL INSTALLATION
              </p>
            </div>
          </div>

          {/* Top-Right Frameless Museum Wall Label (No Box Border, Strict <=6.5% Ghost Watermark) */}
          <aside
            className={`hidden md:flex relative flex-col items-end text-right min-w-[430px] pt-1 transition-all duration-500 ${textDropShadow} ${
              zenMode ? 'opacity-0 -translate-y-3 pointer-events-none' : 'opacity-100 translate-y-0'
            }`}
          >
            {/* Outer wrapper strictly caps ghost opacity at <=6.5% regardless of inner animation */}
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute -top-5 -right-2 transition-opacity duration-700"
              style={{ opacity: isLight ? 0.055 : 0.065 }}
            >
              <span
                key={`wm-${styleDef.index}`}
                className="block font-editorial text-[104px] lg:text-[116px] font-light leading-none tracking-[-0.04em] animate-editorial-reveal"
                style={{ color: isLight ? '#181818' : styleDef.accentHex }}
              >
                {styleDef.index}
              </span>
            </div>

            {/* Foreground Typographic Column Anchored by Dynamic Accent Vertical Hairline */}
            <div className="relative z-10 flex items-stretch gap-4">
              <div className="flex flex-col items-end">
                {/* English Decoded Index + Vertical-Reveal Chinese Title */}
                <div className="flex items-baseline gap-3.5">
                  <span
                    className="font-technical text-[12.5px] font-medium tracking-[0.22em] uppercase"
                    style={{ color: styleDef.accentHex }}
                  >
                    {decodedHeader}
                  </span>
                  <span
                    key={`zh-${activeStyle}`}
                    className="font-editorial text-[28px] lg:text-[32px] font-normal leading-none tracking-[0.14em] animate-editorial-reveal"
                  >
                    {styleDef.zhName}
                  </span>
                </div>

                {/* Wide Orphan-Free Curatorial Note */}
                <p
                  key={`note-${activeStyle}`}
                  className={`mt-2.5 text-[14px] leading-relaxed tracking-[0.04em] lg:whitespace-nowrap animate-editorial-reveal ${inkSecondary}`}
                >
                  {styleDef.note}
                </p>

                {/* Frameless Technical Telemetry Strip */}
                <div className="mt-3.5 flex items-center gap-5 font-technical tabular-nums">
                  <div className="flex items-baseline gap-2">
                    <span className={`text-[11.5px] tracking-[0.14em] uppercase ${inkMuted}`}>VTX</span>
                    <span className="text-[13px] tracking-[0.06em]">{decodedVertices}</span>
                  </div>
                  <span className={`block h-3 w-px ${hairlineBg}`} />
                  <div className="flex items-baseline gap-2">
                    <span className={`text-[11.5px] tracking-[0.14em] uppercase ${inkMuted}`}>PTL</span>
                    <span className="text-[13px] tracking-[0.06em]">
                      {String(stats.petals).padStart(2, '0')}
                    </span>
                  </div>
                  <span className={`block h-3 w-px ${hairlineBg}`} />
                  <div className="flex items-baseline gap-2">
                    <span className={`text-[11.5px] tracking-[0.14em] uppercase ${inkMuted}`}>PTC</span>
                    <span className="text-[13px] tracking-[0.06em]">{decodedParticles}</span>
                  </div>
                </div>

                {/* Material Spec / Chimera Composition Breakdown */}
                <div className="mt-1.5 flex flex-col items-end gap-0.5 font-technical">
                  <span className={`text-[11.5px] tracking-[0.15em] uppercase ${inkMuted}`}>
                    {decodedSpec}
                  </span>
                  {activeStyle === 'chimera' && (
                    <span className={`text-[11.5px] tracking-[0.1em] ${inkSecondary}`}>
                      {stats.chimeraMixLabel}
                    </span>
                  )}
                </div>
              </div>

              {/* Dynamic Color Accent Vertical Wall-Label Hairline */}
              <span
                className="w-[1.5px] self-stretch rounded-full transition-colors duration-700"
                style={{ backgroundColor: styleDef.accentHex, opacity: isLight ? 0.72 : 0.8 }}
              />
            </div>

            {/* Transient 2.4s Monospace Transition Broadcast Micro-Badge (05/08 · SINGULARITY · 奇点超新星) */}
            <div
              aria-live="polite"
              className={`mt-3.5 pr-4 flex items-center gap-2.5 font-technical text-[11.5px] tracking-[0.18em] uppercase transition-all duration-500 ${
                transitionBadgeVisible && transitionBadgeKey > 0
                  ? 'opacity-95 translate-y-0'
                  : 'opacity-0 -translate-y-1.5 pointer-events-none'
              }`}
            >
              <span
                className="block h-px w-5 transition-colors duration-500"
                style={{ backgroundColor: styleDef.accentHex, opacity: 0.65 }}
              />
              <span
                className="inline-block h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: styleDef.accentHex }}
              />
              <span
                key={`tr-${transitionBadgeKey}`}
                className="font-medium tabular-nums"
                style={{ color: styleDef.accentHex }}
              >
                {decodedTransitionCode}
              </span>
              <span className={inkMuted}>·</span>
              <span className={`tracking-[0.14em] ${inkPrimary}`}>{transitionLabel.zhName}</span>
            </div>
          </aside>
        </header>

        {/* BOTTOM FLOATING ARCHITECTURAL CONTROL ISLAND */}
        <footer
          className={`flex flex-col items-center gap-2.5 transition-all duration-500 ${
            zenMode ? 'opacity-0 translate-y-6 pointer-events-none' : 'opacity-100 translate-y-0'
          }`}
        >
          {/* Snapshot Saved Toast */}
          {snapshotNotice && (
            <div
              className={`px-4 py-1.5 border rounded-[2px] font-technical text-[12px] tracking-[0.16em] uppercase animate-editorial-reveal ${hairlineBorder} ${glassIsland}`}
            >
              SAVED · {snapshotNotice}
            </div>
          )}

          {/* Showcase Manual-Takeover Resume Notice */}
          {showcaseActive && showcasePausedByUser && (
            <div
              className={`px-4 py-1 border rounded-[2px] font-technical text-[11.5px] tracking-[0.16em] uppercase ${hairlineBorder} ${glassIsland} ${inkSecondary}`}
            >
              SHOWCASE PAUSED · RESUMING AFTER IDLE
            </div>
          )}

          {/* Positioning wrapper keeps floating volume popover unclipped above the overflow-hidden glass island */}
          <div
            className={`${
              zenMode ? 'pointer-events-none' : 'pointer-events-auto'
            } relative w-full max-w-[1060px]`}
          >
            {/* Floating Museum-Grade Volume Control Popover */}
            {isVolumePanelOpen && (
              <div
                ref={volumePopoverRef}
                id="flora-volume-popover"
                role="dialog"
                aria-label="声景音量调节"
                className={`absolute right-2 sm:right-20 bottom-full mb-2.5 z-30 w-[264px] p-3.5 border rounded-[3px] animate-editorial-reveal ${inkPrimary} ${hairlineBorder} ${glassIsland}`}
              >
                {/* Popover Header */}
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2">
                    <span className="font-technical text-[11.5px] font-medium tracking-[0.18em] uppercase">
                      VOLUME
                    </span>
                    <span className={`text-[12.5px] tracking-[0.06em] ${inkSecondary}`}>声景音量</span>
                  </div>
                  <span
                    className="font-technical text-[13px] font-medium tracking-[0.08em] tabular-nums"
                    style={soundEnabled ? { color: styleDef.accentHex } : undefined}
                  >
                    {soundEnabled ? `${volumePercent}%` : 'MUTED'}
                  </span>
                </div>

                {/* Optical Vernier Volume Slider */}
                <div className="relative mt-2.5 flex items-center h-7">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0.5 flex items-end justify-between"
                  >
                    {VERNIER_TICKS.map((t) => {
                      const isMajor = t === 0 || t === 10 || t === 20
                      const isMid = t % 5 === 0
                      return (
                        <span
                          key={t}
                          className={`block w-px transition-colors duration-500 ${hairlineBg}`}
                          style={{
                            height: isMajor ? '7px' : isMid ? '5px' : '3px',
                            opacity: isMajor ? 0.85 : isMid ? 0.55 : 0.35,
                          }}
                        />
                      )
                    })}
                  </div>
                  <span
                    className={`pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1.5px] transition-colors duration-500 ${hairlineBg}`}
                  />
                  <span
                    className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 h-[2px] transition-colors duration-300"
                    style={{
                      width: `${Math.round(effectiveVolume * 100)}%`,
                      backgroundColor: styleDef.accentHex,
                    }}
                  />
                  <input
                    id="flora-volume-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={soundEnabled ? volumePercent : 0}
                    onChange={(e) => onSoundVolumeChange(Number(e.target.value) / 100)}
                    aria-label="Soundscape master volume percentage"
                    className="flora-slider relative z-10 w-full"
                  />
                </div>

                {/* Quick Presets + Mute Toggle */}
                <div className="mt-3 flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1">
                    {VOLUME_PRESETS.map((preset) => {
                      const isPresetActive =
                        soundEnabled && Math.abs(volumePercent - preset) <= 1
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => onSoundVolumeChange(preset / 100)}
                          onMouseEnter={onUiHover}
                          className={`px-2 py-1 border rounded-[2px] font-technical text-[11px] tracking-[0.06em] tabular-nums transition-colors duration-200 cursor-pointer ${hairlineBorder} ${
                            isPresetActive ? activeTint : ''
                          } ${hoverTint}`}
                          style={
                            isPresetActive
                              ? { borderColor: styleDef.accentHex, color: styleDef.accentHex }
                              : undefined
                          }
                        >
                          {preset}%
                        </button>
                      )
                    })}
                  </div>

                  <button
                    id="flora-volume-mute-btn"
                    type="button"
                    onClick={onToggleSound}
                    onMouseEnter={onUiHover}
                    className={`px-2 py-1 border rounded-[2px] font-technical text-[11px] tracking-[0.1em] uppercase transition-colors duration-200 cursor-pointer ${hairlineBorder} ${
                      !soundEnabled ? activeTint : ''
                    } ${hoverTint}`}
                  >
                    {soundEnabled ? 'MUTE' : 'ON'}
                  </button>
                </div>

                {/* Subtle Micro-Hint */}
                <div
                  className={`mt-2.5 pt-2 border-t flex items-center justify-between font-technical text-[10.5px] tracking-[0.1em] ${hairlineBorder} ${inkMuted}`}
                >
                  <span>[- / +] 调节</span>
                  <span>滚轮微调 · M 静音</span>
                </div>
              </div>
            )}

            {/* Unified Floating Frosted Glass Island */}
            <div
              className={`relative w-full border rounded-[3px] overflow-hidden transition-colors duration-700 ${hairlineBorder} ${glassIsland}`}
            >
            {/* Upper Precision Instrument Bar: Optical Vernier BLOOM Scale + Action Triggers */}
            <div
              className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b transition-colors duration-700 ${hairlineBorder}`}
            >
              {/* Optical Zoom Vernier Scale BLOOM Control */}
              <div className="flex items-center gap-3.5 flex-1 min-w-[215px]">
                <label
                  htmlFor="flora-bloom-slider"
                  className="flex items-baseline gap-2 shrink-0 cursor-pointer"
                >
                  <span className="font-technical text-[12px] font-medium tracking-[0.18em] uppercase">
                    BLOOM
                  </span>
                  <span className={`text-[13px] tracking-[0.06em] ${inkSecondary}`}>绽放度</span>
                </label>

                <div className="relative flex items-center flex-1 max-w-[220px] h-7">
                  {/* Optical micro-scale vernier graduation ticks */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0.5 flex items-end justify-between"
                  >
                    {VERNIER_TICKS.map((t) => {
                      const isMajor = t === 0 || t === 10 || t === 20
                      const isMid = t % 5 === 0
                      return (
                        <span
                          key={t}
                          className={`block w-px transition-colors duration-500 ${hairlineBg}`}
                          style={{
                            height: isMajor ? '7px' : isMid ? '5px' : '3px',
                            opacity: isMajor ? 0.85 : isMid ? 0.55 : 0.35,
                          }}
                        />
                      )
                    })}
                  </div>
                  {/* Base hairline track */}
                  <span
                    className={`pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1.5px] transition-colors duration-700 ${hairlineBg}`}
                  />
                  {/* Live filled accent progress */}
                  <span
                    className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 h-[2px] transition-colors duration-500"
                    style={{
                      width: `${bloomPercent}%`,
                      backgroundColor: styleDef.accentHex,
                    }}
                  />
                  <input
                    id="flora-bloom-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={bloomPercent}
                    onChange={(e) => onBloomChange(Number(e.target.value) / 100)}
                    aria-label="Bloom openness percentage"
                    className="flora-slider relative z-10 w-full"
                  />
                </div>

                <span className="font-technical text-[13.5px] font-medium tracking-[0.08em] tabular-nums w-11 text-right shrink-0">
                  {String(bloomPercent).padStart(2, '0')}%
                </span>
              </div>

              {/* Right Instrument Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {/* 06 // CHIMERA Exclusive SHUFFLE Button */}
                {activeStyle === 'chimera' && (
                  <button
                    id="flora-chimera-shuffle-btn"
                    type="button"
                    onClick={onShuffleChimera}
                    onMouseEnter={onUiHover}
                    className={`group relative flex items-center gap-1.5 px-3 py-1.5 border rounded-[2px] text-[13px] transition-colors duration-300 cursor-pointer ${hairlineBorder} ${hoverTint}`}
                  >
                    <span
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] opacity-85"
                      style={{ backgroundColor: styleDef.accentHex }}
                    />
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                      className="transition-transform duration-500 ease-out"
                      style={{ transform: `rotate(${shuffleCount * 180}deg)` }}
                    >
                      <path
                        d="M2.5 4.5H5.4L10.6 11.5H13.5M11.6 9.6L13.5 11.5L11.6 13.4M2.5 11.5H5.4L10.6 4.5H13.5M11.6 2.6L13.5 4.5L11.6 6.4"
                        stroke="currentColor"
                        strokeWidth="1.35"
                        strokeLinecap="square"
                      />
                    </svg>
                    <span className="font-technical text-[12px] tracking-[0.12em]">SHUFFLE</span>
                    <span className={`hidden xl:inline ${inkSecondary}`}>重组</span>
                  </button>
                )}

                {/* MORPH Transition Mode Micro-Selector (Hotkey T · AUTO or 8 locked single modes) */}
                <button
                  id="flora-morph-mode-btn"
                  type="button"
                  onClick={onCycleTransitionSelection}
                  onMouseEnter={onUiHover}
                  aria-pressed={isMorphLocked}
                  title={
                    lockedLabel
                      ? `过场锁定：${lockedLabel.index}/08 ${lockedLabel.zhName} (点击或按 T 切换)`
                      : '过场模式：8 套跨家族随机防连抽 (点击或按 T 锁定单一过场)'
                  }
                  className={`relative flex items-center gap-1.5 px-3 py-1.5 border rounded-[2px] text-[12.5px] transition-colors duration-300 cursor-pointer ${hairlineBorder} ${
                    isMorphLocked ? activeTint : ''
                  } ${hoverTint}`}
                >
                  {isMorphLocked && (
                    <span
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] opacity-85"
                      style={{ backgroundColor: styleDef.accentHex }}
                    />
                  )}
                  <span
                    className="inline-block h-1.5 w-1.5 rotate-45 transition-all duration-300"
                    style={{
                      backgroundColor: isMorphLocked ? styleDef.accentHex : 'currentColor',
                      opacity: isMorphLocked ? 1 : 0.45,
                    }}
                  />
                  <span className="font-technical text-[11.5px] tracking-[0.12em]">MORPH</span>
                  <span className={inkMuted}>·</span>
                  <span
                    className={
                      isMorphLocked
                        ? 'font-medium tracking-[0.06em]'
                        : `font-technical text-[11.5px] tracking-[0.12em] ${inkSecondary}`
                    }
                    style={isMorphLocked ? { color: styleDef.accentHex } : undefined}
                  >
                    {lockedLabel ? lockedLabel.shortZh : 'AUTO'}
                  </span>
                </button>

                {/* SHOWCASE / 自动巡展 Toggle */}
                <button
                  id="flora-showcase-btn"
                  type="button"
                  onClick={onToggleShowcase}
                  onMouseEnter={onUiHover}
                  aria-pressed={showcaseActive}
                  className={`flex items-center gap-2 px-3 py-1.5 border rounded-[2px] text-[13px] transition-colors duration-300 cursor-pointer ${hairlineBorder} ${
                    showcaseActive ? activeTint : ''
                  } ${hoverTint}`}
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full transition-all duration-300"
                    style={{
                      backgroundColor: showcaseActive ? styleDef.accentHex : 'currentColor',
                      opacity: showcaseActive ? (showcasePausedByUser ? 0.55 : 1) : 0.28,
                    }}
                  />
                  <span className="font-technical text-[12px] tracking-[0.12em]">SHOWCASE</span>
                  <span className={showcaseActive ? inkPrimary : inkSecondary}>巡展</span>
                </button>

                {/* ORBIT Auto-Rotate Toggle */}
                <button
                  id="flora-autorotate-btn"
                  type="button"
                  onClick={onToggleAutoRotate}
                  onMouseEnter={onUiHover}
                  aria-pressed={autoRotate}
                  className={`flex items-center gap-2 px-3 py-1.5 border rounded-[2px] font-technical text-[12px] tracking-[0.12em] uppercase transition-colors duration-300 cursor-pointer ${hairlineBorder} ${
                    autoRotate ? activeTint : ''
                  } ${hoverTint}`}
                >
                  <span
                    className="inline-block h-1.5 w-1.5 rounded-[1px]"
                    style={{
                      backgroundColor: autoRotate ? styleDef.accentHex : 'currentColor',
                      opacity: autoRotate ? 1 : 0.25,
                    }}
                  />
                  <span className={autoRotate ? inkPrimary : inkSecondary}>ORBIT</span>
                </button>

                {/* SOUND Web Audio Soundscape Toggle */}
                <button
                  id="flora-sound-btn"
                  type="button"
                  onClick={onToggleSound}
                  onMouseEnter={onUiHover}
                  aria-pressed={soundEnabled}
                  title="Web Audio 声景开关 (M)"
                  className={`flex items-center gap-2 px-3 py-1.5 border rounded-[2px] font-technical text-[12px] tracking-[0.12em] uppercase transition-colors duration-300 cursor-pointer ${hairlineBorder} ${
                    soundEnabled ? activeTint : ''
                  } ${hoverTint}`}
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="M2.5 6.2H5.2L8.6 3.4V12.6L5.2 9.8H2.5V6.2Z"
                      stroke="currentColor"
                      strokeWidth="1.25"
                    />
                    {soundEnabled ? (
                      <path
                        d="M11 5.6C11.9 6.3 12.4 7.1 12.4 8C12.4 8.9 11.9 9.7 11 10.4M12.8 3.9C14.1 5 14.8 6.4 14.8 8C14.8 9.6 14.1 11 12.8 12.1"
                        stroke="currentColor"
                        strokeWidth="1.2"
                        strokeLinecap="square"
                      />
                    ) : (
                      <path
                        d="M11 6L14.2 10M14.2 6L11 10"
                        stroke="currentColor"
                        strokeWidth="1.2"
                        strokeLinecap="square"
                      />
                    )}
                  </svg>
                  <span className={soundEnabled ? inkPrimary : inkSecondary}>SOUND</span>
                </button>

                {/* VOLUME Popover Trigger + Acoustic Level Meter (Click to open, Wheel to nudge) */}
                <button
                  ref={volumeButtonRef}
                  id="flora-volume-btn"
                  type="button"
                  onClick={() => setVolumeOpen((open) => !open)}
                  onWheel={(e) => {
                    const delta = e.deltaY < 0 ? 0.05 : -0.05
                    onSoundVolumeChange(soundVolume + delta)
                  }}
                  onMouseEnter={onUiHover}
                  aria-expanded={isVolumePanelOpen}
                  aria-controls="flora-volume-popover"
                  aria-label={`调节声景音量，当前 ${soundEnabled ? `${volumePercent}%` : '已静音'}`}
                  title="调节声景音量（点击展开滑杆 / 滚轮微调 / 快捷键 - / +）"
                  className={`relative flex items-center gap-1.5 px-2.5 py-1.5 border rounded-[2px] font-technical text-[11.5px] tracking-[0.08em] tabular-nums transition-colors duration-300 cursor-pointer ${hairlineBorder} ${
                    isVolumePanelOpen ? activeTint : ''
                  } ${hoverTint}`}
                >
                  {isVolumePanelOpen && (
                    <span
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] opacity-85"
                      style={{ backgroundColor: styleDef.accentHex }}
                    />
                  )}
                  <span aria-hidden="true" className="flex items-end gap-[2px] h-3">
                    {[
                      { h: 5, threshold: 0.05 },
                      { h: 8, threshold: 0.4 },
                      { h: 11, threshold: 0.75 },
                    ].map((bar, idx) => {
                      const lit = effectiveVolume >= bar.threshold
                      return (
                        <span
                          key={idx}
                          className="block w-[2px] rounded-[0.5px] transition-all duration-200"
                          style={{
                            height: `${bar.h}px`,
                            backgroundColor: lit ? styleDef.accentHex : 'currentColor',
                            opacity: lit ? 1 : 0.24,
                          }}
                        />
                      )
                    })}
                  </span>
                  <span className={soundEnabled ? inkPrimary : inkMuted}>
                    {soundEnabled ? `${String(volumePercent).padStart(2, '0')}%` : 'OFF'}
                  </span>
                </button>

                {/* SNAPSHOT High-Res Wallpaper Export */}
                <button
                  id="flora-snapshot-btn"
                  type="button"
                  onClick={onSnapshot}
                  onMouseEnter={onUiHover}
                  title="导出高清纯净壁纸 (S)"
                  aria-label="Export high-resolution wallpaper snapshot"
                  className={`flex items-center gap-1.5 px-3 py-1.5 border rounded-[2px] font-technical text-[12px] tracking-[0.12em] uppercase transition-colors duration-300 cursor-pointer ${hairlineBorder} ${hoverTint}`}
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="M2 5.2H4.6L5.8 3.4H10.2L11.4 5.2H14V12.6H2V5.2Z"
                      stroke="currentColor"
                      strokeWidth="1.2"
                    />
                    <circle cx="8" cy="8.9" r="2.2" stroke="currentColor" strokeWidth="1.2" />
                  </svg>
                  <span className="hidden lg:inline">SNAP</span>
                </button>

                {/* ZEN Immersive View Toggle */}
                <button
                  id="flora-zen-btn"
                  type="button"
                  onClick={onToggleZen}
                  onMouseEnter={onUiHover}
                  title="沉浸观展模式 (H)"
                  className={`flex items-center gap-1.5 px-3 py-1.5 border rounded-[2px] text-[13px] transition-colors duration-300 cursor-pointer ${hairlineBorder} ${hoverTint}`}
                >
                  <span className="font-technical text-[12px] tracking-[0.12em]">ZEN</span>
                  <span className={`hidden lg:inline ${inkSecondary}`}>沉浸</span>
                </button>
              </div>
            </div>

            {/* Lower 6-Dimension Exhibition Dial + Sliding Indicator + 2px Showcase Progress Filament */}
            <nav aria-label="Visual dimension selector" className="relative grid grid-cols-3 sm:grid-cols-6">
              {STYLE_ORDER.map((id, idx) => {
                const item = STYLES[id]
                const isActive = id === activeStyle
                return (
                  <button
                    key={id}
                    id={`flora-style-btn-${id}`}
                    type="button"
                    onClick={() => onSelectStyle(id)}
                    onMouseEnter={onUiHover}
                    aria-current={isActive ? 'true' : undefined}
                    className={`group relative flex flex-col items-start justify-center px-4 py-3.5 text-left transition-colors duration-300 cursor-pointer ${
                      idx > 0 ? `border-l ${hairlineBorder}` : ''
                    } ${idx >= 3 ? `border-t sm:border-t-0 ${hairlineBorder}` : ''} ${
                      isActive ? activeTint : ''
                    } ${hoverTint}`}
                  >
                    {/* 2px Showcase Live Countdown Progress Filament along active tab's top edge */}
                    {isActive && showcaseActive && (
                      <span
                        ref={showcaseBarRef}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] origin-left"
                        style={{
                          backgroundColor: item.accentHex,
                          transform: 'scaleX(0)',
                        }}
                      />
                    )}

                    <div className="flex items-center gap-2 font-technical text-[12px] tracking-[0.14em]">
                      <span className={isActive ? 'opacity-90' : 'opacity-48'}>{item.index}</span>
                      <span className={isActive ? 'opacity-100 font-medium' : 'opacity-74'}>
                        {item.code}
                      </span>
                    </div>
                    <span
                      className={`mt-1 text-[13.5px] tracking-[0.1em] transition-opacity duration-300 ${
                        isActive ? 'opacity-100 font-medium' : 'opacity-58 group-hover:opacity-84'
                      }`}
                    >
                      {item.zhName}
                    </span>
                  </button>
                )
              })}

              {/* Physics-Eased Sliding Light Indicator Gliding Smoothly Under Active Tab (Desktop 6-col) */}
              <span
                aria-hidden="true"
                className="pointer-events-none hidden sm:block absolute bottom-0 left-0 h-[2px] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  width: 'calc(100% / 6)',
                  transform: `translateX(${activeIdx * 100}%)`,
                  backgroundColor: styleDef.accentHex,
                }}
              />
            </nav>
            </div>
          </div>

          {/* Crisp Readable Keyboard Legend */}
          <div
            className={`hidden md:flex items-center gap-4 px-4 py-1 font-technical text-[11.5px] tracking-[0.15em] uppercase ${textDropShadow} ${inkMuted}`}
          >
            <span>1–6 维度切换</span>
            <span className="opacity-35">/</span>
            <span>T 过场模式</span>
            <span className="opacity-35">/</span>
            <span>P 自动巡展</span>
            <span className="opacity-35">/</span>
            <span>H 沉浸观展</span>
            <span className="opacity-35">/</span>
            <span>M 声景</span>
            <span className="opacity-35">/</span>
            <span>-/+ 音量</span>
            <span className="opacity-35">/</span>
            <span>S 壁纸截图</span>
            {activeStyle === 'chimera' && (
              <>
                <span className="opacity-35">/</span>
                <span>R 随机重组</span>
              </>
            )}
          </div>
        </footer>
      </div>

      {/* Minimal Corner Restore Trigger Exclusively in ZEN Immersive Mode */}
      {zenMode && (
        <button
          id="flora-exit-zen-btn"
          type="button"
          onClick={onToggleZen}
          onMouseEnter={onUiHover}
          className={`pointer-events-auto fixed bottom-6 right-6 z-20 flex items-center gap-2.5 px-4 py-2 border rounded-[2px] font-technical text-[12px] tracking-[0.16em] uppercase transition-all duration-300 cursor-pointer ${inkPrimary} ${hairlineBorder} ${glassIsland} ${hoverTint}`}
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M2.5 6V2.5H6M10 2.5H13.5V6M13.5 10V13.5H10M6 13.5H2.5V10"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinecap="square"
            />
          </svg>
          <span>EXIT ZEN · H</span>
        </button>
      )}
    </>
  )
}
