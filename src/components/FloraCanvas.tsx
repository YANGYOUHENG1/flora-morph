import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { STYLES } from '../scene/config/styles'
import { FloraEngine } from '../scene/FloraEngine'
import type { FloraStats, StyleId, TransitionMode } from '../types/flora'

export interface FloraCanvasHandle {
  captureSnapshotDataUrl: () => string | null
  flyToStylePreset: (styleId: StyleId) => void
}

export interface StyleTransitionRequest {
  trigger: number
  style: StyleId
  flyCamera: boolean
  mode: TransitionMode
}

export interface ChimeraShuffleRequest {
  nonce: number
  mode: TransitionMode
}

interface FloraCanvasProps {
  initialStyle: StyleId
  styleRequest: StyleTransitionRequest
  shuffleRequest: ChimeraShuffleRequest
  bloom: number
  autoRotate: boolean
  onStatsChange: (stats: FloraStats) => void
  onUserCameraStart: () => void
  onUserCameraEnd: () => void
}

export const FloraCanvas = forwardRef<FloraCanvasHandle, FloraCanvasProps>(function FloraCanvas(
  {
    initialStyle,
    styleRequest,
    shuffleRequest,
    bloom,
    autoRotate,
    onStatsChange,
    onUserCameraStart,
    onUserCameraEnd,
  },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const engineRef = useRef<FloraEngine | null>(null)
  const callbacksRef = useRef({ onStatsChange, onUserCameraStart, onUserCameraEnd })
  const initialPropsRef = useRef({ initialStyle, bloom, autoRotate })

  useEffect(() => {
    callbacksRef.current = { onStatsChange, onUserCameraStart, onUserCameraEnd }
  }, [onStatsChange, onUserCameraStart, onUserCameraEnd])

  useImperativeHandle(
    ref,
    () => ({
      captureSnapshotDataUrl: () => engineRef.current?.captureSnapshotDataUrl() ?? null,
      flyToStylePreset: (styleId: StyleId) => {
        engineRef.current?.flyToCameraPreset(STYLES[styleId].cameraPreset)
      },
    }),
    [],
  )

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const init = initialPropsRef.current
    const engine = new FloraEngine(container, init.initialStyle, init.bloom, init.autoRotate, {
      onStatsChange: (stats) => callbacksRef.current.onStatsChange(stats),
      onUserCameraStart: () => callbacksRef.current.onUserCameraStart(),
      onUserCameraEnd: () => callbacksRef.current.onUserCameraEnd(),
    })
    engineRef.current = engine

    return () => {
      engine.dispose()
      engineRef.current = null
    }
  }, [])

  useEffect(() => {
    if (styleRequest.trigger === 0) return
    engineRef.current?.setStyle(styleRequest.style, styleRequest.flyCamera, styleRequest.mode)
  }, [styleRequest])

  useEffect(() => {
    engineRef.current?.setBloom(bloom)
  }, [bloom])

  useEffect(() => {
    engineRef.current?.setAutoRotate(autoRotate)
  }, [autoRotate])

  useEffect(() => {
    if (shuffleRequest.nonce > 0) {
      engineRef.current?.shuffleChimera(shuffleRequest.mode)
    }
  }, [shuffleRequest])

  return (
    <div
      ref={containerRef}
      id="flora-canvas-host"
      aria-label="FLORA // MORPH interactive 3D procedural sculpture"
      className="fixed inset-0 h-screen w-screen overflow-hidden touch-none cursor-grab active:cursor-grabbing"
    />
  )
})
