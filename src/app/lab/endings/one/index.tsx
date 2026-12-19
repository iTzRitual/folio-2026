'use client'

import { useEffect, type RefObject } from 'react'
import { play } from './love-line'
import s from './one.module.css'

type Props = { screen: RefObject<HTMLCanvasElement | null>; progress: number; reduced: boolean; back: () => void }

function Icon({ d }: { d: string }) {
  return <svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d={d} /></svg>
}

export default function LoveLine({ progress, reduced, back, screen }: Props) {
  const p = reduced ? 1 : progress
  const visible = p > .10
  const active = p >= .65
  useEffect(() => {
    if (visible && screen.current) return play(screen.current, reduced)
  }, [visible, reduced, screen])

  if (!visible) return null
  const opening = Math.max(0, (.63 - p) / .12) ** 2
  return (
    <div className={s.game} inert={!active} style={{ opacity: Math.max(0, Math.min(1, (p - .46) / .055)), pointerEvents: active ? 'auto' : 'none' }}>
      <canvas className={s.sky} ref={screen} tabIndex={active ? 0 : -1}
        style={{ width: p < .512 ? "133.333dvh" : "100%", clipPath: opening ? `inset(${Math.min(50, opening * 50)}% 0)` : 'none' }}
        aria-label="Love Line. Tap to hook flying mail. Catch several letters in one shot for bonus hearts. Arrow keys aim, space fires." />
      <nav className={s.actions} aria-label="Contact" style={{ opacity: Math.max(0, 1 - opening * 12) }}>
        <a className={s.mail} href="mailto:hello@natanmokrzycki.com">
          hello@natanmokrzycki.com<Icon d="M4 1h11v11h-3V6h-1v2H9v2H7v2H5v2H2v-3h2V9h2V7h2V5h2V4H4z" />
        </a>
        <button type="button" onClick={back}><Icon d="M6 1h2v4h5v2h2v6h-2v2H7v-3h5V8H8v4H6v-2H4V8H2V6H0V5h2V4h2V3h2z" />Back</button>
        <a href="/cv/natan-mokrzycki-draft.pdf" download aria-label="Download CV">CV<Icon d="M6 1h4v6h4v1h-2v2h-2v2H6v-2H4V8H2V7h4zM1 13h14v2H1z" /></a>
      </nav>
    </div>
  )
}
