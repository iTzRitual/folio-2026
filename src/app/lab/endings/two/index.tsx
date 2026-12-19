'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { paint, type Hit } from './skyline'
import s from './roomtone.module.css'

const pads = [
  ['Lamp', 'M5 33h19M13 33 5 19 18 7l5 4M19 18l10-10 5 15zM24 24l-2 4m8-3 1 4M5 16v5', 262, 'sine', 3],
  ['Keyboard', 'M3 9h34v22H3zM8 15h1m6 0h1m6 0h1m6 0h1M8 20h1m6 0h1m6 0h1m6 0h1M13 25h14', 294, 'triangle', 2],
  ['Mouse', 'M10 15a10 10 0 0 1 20 0v10a10 10 0 0 1-20 0zM20 5v11m-10 1h20', 330, 'sine', 5],
  ['Speaker', 'M9 4h22v32H9zM22 11a2 2 0 1 1-4 0 2 2 0 0 1 4 0M26 25a6 6 0 1 1-12 0 6 6 0 0 1 12 0M20 25h.1', 392, 'sine', .5],
  ['Headphones', 'M5 25V18a15 15 0 1 1 30 0v7M5 20h8v13h-3a5 5 0 0 1-5-5zM35 20h-8v13h3a5 5 0 0 0 5-5z', 440, 'triangle', 1.01],
  ['Skateboard', 'M3 25q3 5 10 1L30 15q5-3 4-9M19 31a2 2 0 1 1-4 0 2 2 0 0 1 4 0M34 21a2 2 0 1 1-4 0 2 2 0 0 1 4 0', 523, 'triangle', 1.5],
  ['Controller', 'M14 9h12q7 0 9 10l2 9q-1 8-7 3l-5-6H15l-5 6q-6 5-7-3l2-9q2-10 9-10zM10 17h7m-3.5-3.5v7M25 19h.3M29 15h.3', 587, 'square', 2],
  ['Window', 'M5 5h30v28H5zM2 34h36M18 5v28M6 22h6v10M19 26h8v6M26 12v6m-3-3h6', 659, 'sine', 2.01],
] as const
const address = 'hello@natanmokrzycki.com'
const demo = '13586523'
const icon = (d: string, size = 24) => <svg aria-hidden="true" viewBox={`0 0 ${size} ${size}`} fill="none" stroke="currentColor" strokeWidth={size / 12} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>

function sound(ctx: AudioContext, key: number) {
  const [, , pitch, wave, ratio] = pads[key - 1], t = ctx.currentTime
  for (const harmonic of [1, ratio]) {
    const osc = ctx.createOscillator(), gain = ctx.createGain()
    const base = harmonic === 1, duration = base ? .57 : .27
    osc.type = base ? wave : 'sine'
    osc.frequency.setValueAtTime(pitch * harmonic * 1.04, t)
    osc.frequency.exponentialRampToValueAtTime(pitch * harmonic, t + .025)
    gain.gain.setValueAtTime(0, t).linearRampToValueAtTime(base && wave !== 'square' ? .19 : .06, t + .006)
    gain.gain.exponentialRampToValueAtTime(.0001, t + duration)
    osc.connect(gain).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + duration)
  }
}

export default function Roomtone({ progress, reduced, back }: { progress: number; reduced: boolean; back: () => void }) {
  const p = reduced ? 1 : progress, enabled = p >= .65
  const visible = p >= .54
  const ramp = (from: number, to: number) => Math.min(1, Math.max(0, (p - from) / (to - from)))
  const [score, setScore] = useState(''), [step, setStep] = useState(-1), [lit, setLit] = useState(0)
  const canvas = useRef<HTMLCanvasElement>(null), audio = useRef<AudioContext | null>(null)
  const last = useRef<Hit>({ time: -1000, key: 0 }), finger = useRef(0)
  const timer = useRef(0), light = useRef(0)
  const stop = useCallback(() => { window.clearTimeout(timer.current); setStep(-1) }, [])
  const hit = useCallback((key: number) => {
    last.current = { time: performance.now(), key }
    setLit(key)
    window.clearTimeout(light.current)
    light.current = window.setTimeout(() => setLit(0), 145)
    if (!window.AudioContext) return
    const ctx = audio.current ??= new AudioContext()
    if (ctx.state !== 'running') void ctx.resume()
    sound(ctx, key)
  }, [])
  const enter = useCallback((key: number) => {
    stop()
    setScore(old => key ? (old + key).slice(-8) : old.slice(0, -1))
    if (key) hit(key)
  }, [stop, hit])
  const play = () => {
    if (step >= 0) return stop()
    const tune = score || demo
    let i = 0
    const tick = () => {
      if (i === tune.length) return stop()
      setStep(i)
      hit(Number(tune[i++]))
      timer.current = window.setTimeout(tick, 245)
    }
    tick()
  }
  useEffect(() => () => {
    window.clearTimeout(timer.current)
    window.clearTimeout(light.current)
    void audio.current?.close()
    audio.current = null
  }, [])
  useEffect(() => {
    if (!enabled) return stop()
    const type = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.defaultPrevented) return
      if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.matches('input, textarea, select'))) return
      if (/^[1-8]$/.test(e.key)) enter(Number(e.key))
      if (e.key === 'Backspace' && score) { e.preventDefault(); enter(0) }
    }
    window.addEventListener('keydown', type)
    return () => window.removeEventListener('keydown', type)
  }, [enabled, enter, score, stop])
  useEffect(() => {
    const screen = canvas.current
    if (!screen || !visible) return
    const draw = () => paint(screen, last.current, reduced)
    const resize = new ResizeObserver(draw)
    resize.observe(screen)
    const animation = reduced ? 0 : window.setInterval(draw, 80)
    draw()
    return () => { resize.disconnect(); window.clearInterval(animation) }
  }, [reduced, visible])
  const glide = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || e.button > 0) return
    if (e.type === 'pointerdown') { e.currentTarget.setPointerCapture(e.pointerId); finger.current = 0 }
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('button')
    const key = Number(target?.dataset.tone)
    if (key && key !== finger.current) { finger.current = key; enter(key) }
  }

  const tune = score || demo
  const mail = 'mailto:' + address + (score ? '?subject=' + encodeURIComponent('Hello Natan!  ♫ ' + score) : '')
  const style = { opacity: ramp(.54, .68), '--open': 1 - (1 - ramp(.68, .87)) ** 3, '--rise': ramp(.61, .94) } as CSSProperties
  return <section className={s.body} style={style} inert={!enabled} aria-label="Roomtone by Natan Mokrzycki">
    <div className={s.rack}>
      <div className={s.mark}>{icon('M4 13v10M11 8v20M18 4v28M25 8v20M32 13v10', 36)}</div>
      <header className={s.head}>
        <strong>Roomtone</strong><i aria-hidden="true" />
        <button onClick={() => { stop(); back() }}>{icon('M10 5 4 11l6 6M4 11h10q6 0 6 6v2')}Room</button>
      </header>
      <div className={s.glass}>
        <canvas ref={canvas} aria-hidden="true" />
        <div className={s.readout}>
          {score || step >= 0 ? <output aria-label="Ringtone">{icon('M9 18V6l11-2v12M9 18a3 2 0 1 1-6 0 3 2 0 1 1 6 0M20 16a3 2 0 1 1-6 0 3 2 0 1 1 6 0')}
            {tune.padEnd(8, '–').split('').map((d, i) => <b data-on={step === i} key={i}>{d}</b>)}</output>
            : <a href={mail}>{address}</a>}
        </div>
      </div>
      <div className={s.pads} onPointerDown={glide} onPointerMove={glide}>
        {pads.map(([name, path], i) => <button key={name} data-tone={i + 1} data-lit={lit === i + 1}
          aria-label={`${i + 1} · ${name}`} aria-keyshortcuts={String(i + 1)} onClick={e => { if (!e.detail) enter(i + 1) }}>
          <span>{i + 1}</span>{icon(path, 40)}
        </button>)}
      </div>
      <div className={s.actions}>
        <button onClick={play} aria-label={step >= 0 ? 'Stop' : score ? 'Play ringtone' : 'Play demo'}>
          {icon(step >= 0 ? 'M5 5h14v14H5z' : 'M6 4v16l14-8z')}<span>{step >= 0 ? 'Stop' : score ? 'Play' : 'Demo'}</span>
        </button>
        <button disabled={!score} onClick={() => enter(0)} aria-label="Delete last note">{icon('M9 5h12v14H9l-7-7zM12 9l6 6m0-6-6 6')}</button>
        <a href="/cv/natan-mokrzycki-draft.pdf" download>{icon('M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4')}CV</a>
        <a href={mail}>{icon(score ? 'M10 18V6l10-2v12M10 18a3 2 0 1 1-6 0 3 2 0 1 1 6 0M20 16a3 2 0 1 1-6 0 3 2 0 1 1 6 0' : 'M2 5h20v14H2zM3 6l9 7 9-7')}Email Natan</a>
      </div>
    </div>
  </section>
}
