import { useEffect, useRef, useState } from 'react'

const SCRAMBLE_GLYPHS = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ/·—'

/**
 * Mechanical flip-board / character decode animation (~380ms)
 * for museum telemetry codes, style names, and live counters.
 */
export function useTextScramble(target: string, durationMs = 380): string {
  const [display, setDisplay] = useState(target)
  const prevTargetRef = useRef(target)

  useEffect(() => {
    if (prevTargetRef.current === target) return
    prevTargetRef.current = target

    let rafId = 0
    const start = performance.now()
    const chars = Array.from(target)

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs)
      const resolvedCount = Math.floor(progress * chars.length)

      let out = ''
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i]
        if (ch === ' ' || ch === '/' || ch === '·' || ch === ',' || ch === '.') {
          out += ch
        } else if (i < resolvedCount || progress >= 1) {
          out += ch
        } else {
          // Only scramble ASCII alphanumerics smoothly; reveal CJK cleanly
          if (ch.charCodeAt(0) < 128) {
            const idx = Math.floor((now * 0.04 + i * 7.3) % SCRAMBLE_GLYPHS.length)
            out += SCRAMBLE_GLYPHS[idx]
          } else {
            out += ch
          }
        }
      }
      setDisplay(out)

      if (progress < 1) {
        rafId = requestAnimationFrame(tick)
      }
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [target, durationMs])

  return display
}
