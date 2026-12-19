'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import s from './press.module.css'

type Stamp = { letter: string; width: number }
type Props = { progress: number; reduced: boolean; back: () => void }
const inks = ['#2439bf', '#db381c', '#007660', '#231e1a']
const email = 'hello@natanmokrzycki.com'
const keys = 'QWERTYUIOPASDFGHJKL⌫◉ZXCVBNM!✳'
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const stamp = (letter: string): Stamp => ({ letter, width: letter === '!' ? .55 : 1 })
const hello = Array.from('HELLO!', stamp)

function printCard(canvas: HTMLCanvasElement, letters: Stamp[], ink: string, count: number) {
  const h = Math.round(1000 * canvas.clientHeight / canvas.clientWidth)
  if (!Number.isFinite(h) || !h) return
  canvas.width = 1600
  canvas.height = h * 1.6
  const c = canvas.getContext('2d')!
  c.scale(1.6, 1.6)
  c.fillStyle = '#fff8e6'
  c.fillRect(0, 0, 1000, h)
  for (const x of [38, 962]) {
    c.globalCompositeOperation = 'destination-out'
    for (let y = h / 2 % 58; y < h; y += 58) {
      c.beginPath(); c.arc(x, y, 13, 0, 7); c.fill()
    }
    c.globalCompositeOperation = 'source-over'
    c.fillStyle = '#b7ab96'
    for (let y = 0; y < h; y += 13) c.fillRect(x < 500 ? 74 : 925, y, 1, 7)
  }
  c.fillStyle = c.strokeStyle = '#221f1c'
  c.save()
  c.translate(149, h * .14)
  c.lineWidth = 3
  for (let i = 0; i < 16; i++) {
    c.rotate(Math.PI / 16); c.beginPath(); c.ellipse(0, 0, 36, 12, 0, 0, 7); c.stroke()
  }
  c.restore()
  c.font = 'bold 53px Arial, sans-serif'
  c.letterSpacing = '-2.7px'
  c.fillText('Natan Mokrzycki', 205, h * .14 + 17)
  c.font = 'bold 34px monospace'
  c.letterSpacing = '0px'
  c.fillText('FOLIO ’26', 706, h * .14 + 13, 180)
  c.font = 'bold 51px Arial, sans-serif'
  c.letterSpacing = '-1.8px'
  c.fillText(email, 112, h * .864 + 12, 690)
  c.fillRect(113, h * .864 + 24, 774, 3)
  c.save()
  c.translate(880, h * .864 - 20)
  c.lineWidth = 6
  c.stroke(new Path2D('M-34 34L0 0H-32M0 0V32'))
  c.restore()

  const rows = letters.length > 7 ? [letters.slice(0, 6), letters.slice(6)] : [letters]
  const line = h * .52 / rows.length
  rows.forEach((row, r) => {
    const unit = Math.min(302, 770 / row.reduce((sum, a) => sum + a.width, 0))
    let x = 500 - row.reduce((sum, a) => sum + a.width * unit, 0) / 2
    row.forEach(({ letter, width }, i) => {
      const w = width * unit, height = Math.min(line * .85, unit * 2.16, 362)
      x += w / 2
      if (i < count && letter !== ' ') {
        c.save()
        c.translate(x, h * .497 + line * (r - (rows.length - 1) / 2) + Math.sin(i * 5) * height * .047)
        c.rotate([-.085, .064, -.12, .04, .1, -.14, .035][i])
        c.fillStyle = c.strokeStyle = ink
        if (letter === '✳' || letter === 'O') {
          c.scale(w / 100, height / 100)
          for (let j = 0; j < 12; j++) {
            if (letter === '✳') { c.rotate(Math.PI / 12); c.fillRect(-3, -50, 6, 100) }
            else { c.lineWidth = 2.6; c.beginPath(); c.arc(0, 0, 48 - j * 3.65, 0, 7); c.stroke() }
          }
        } else {
          const reverse = i === 2 || i === 6, serif = i === 1 || i === 4
          if (reverse) { c.fillRect(-w / 2, -height * .52, w, height * 1.04); c.fillStyle = c.strokeStyle = '#fff8e6' }
          c.font = serif ? 'italic bold 100px Georgia, serif' : '900 100px Arial, sans-serif'
          const m = c.measureText(letter)
          c.scale(w * (reverse ? .65 : .82) / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight), height * (reverse ? .73 : .91) / m.actualBoundingBoxAscent)
          c.translate((m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, m.actualBoundingBoxAscent / 2)
          c.lineWidth = serif ? 2 : 5
          c.fillText(letter, 0, 0); c.strokeText(letter, 0, 0)
          if (!i) { c.lineWidth = .8; for (let j = 1; j < 5; j++) c.strokeText(letter, -j * 2, j * 1.4) }
        }
        c.restore()
      }
      x += w / 2
    })
  })
}

export default function CarbonCopy({ progress, reduced, back }: Props) {
  const p = reduced ? 1 : progress, live = p >= .65
  const zoom = (1 - clamp((p - .48) / .21)) ** 2
  const [custom, setCustom] = useState<Stamp[] | null>(null)
  const [color, setColor] = useState(0)
  const [down, setDown] = useState('')
  const card = useRef<HTMLCanvasElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const count = custom ? 12 : Math.floor(clamp((p - .68) / .26) * 6 + .001)
  const release = useCallback(() => { window.clearInterval(timer.current); setDown('') }, [])
  const press = useCallback((key: string) => {
    release()
    setDown(key)
    if (key === '◉') return setColor(n => (n + 1) % inks.length)
    if (key === '⌫') return setCustom(old => (old ?? hello).slice(0, -1))
    setCustom(old => [...(old?.slice(-11) ?? []), stamp(key)])
    const start = performance.now()
    if (key !== ' ' && !reduced) timer.current = window.setInterval(() => {
      const t = clamp((performance.now() - start - 120) / 820)
      if (t) setCustom(old => old && [...old.slice(0, -1), { letter: key, width: stamp(key).width * (1 + 1.8 * t) }])
      if (t === 1) window.clearInterval(timer.current)
    }, 32)
  }, [release, reduced])

  useLayoutEffect(() => {
    const el = card.current!
    const paint = () => printCard(el, custom ?? hello, inks[color], count)
    paint()
    const observer = new ResizeObserver(paint)
    observer.observe(el)
    return () => observer.disconnect()
  }, [custom, color, count])

  useEffect(() => {
    if (!live) return
    const type = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.defaultPrevented) return
      const k = e.key === 'Backspace' ? '⌫' : e.key.toUpperCase()
      if (k.length !== 1 || !(keys + ' ').includes(k) || (k === ' ' && e.target instanceof HTMLButtonElement)) return
      e.preventDefault()
      if (!e.repeat) press(k)
    }
    window.addEventListener('keydown', type)
    const ends = ['keyup', 'pointerup', 'pointercancel', 'blur']
    ends.forEach(name => window.addEventListener(name, release))
    return () => {
      window.removeEventListener('keydown', type)
      ends.forEach(name => window.removeEventListener(name, release))
      release()
    }
  }, [live, press, release])

  function save() {
    const link = document.createElement('a')
    link.download = 'carbon-copy.png'
    link.href = card.current!.toDataURL()
    link.click()
  }
  const keycap = (k: string) => <button key={k} aria-label={({'◉':'Change ink','⌫':'Backspace','✳':'Starburst',' ':'Space'} as Record<string,string>)[k] ?? k}
    data-down={down === k || (!custom && !reduced && p < .94 && count > 0 && hello[count - 1].letter === k)}
    onPointerDown={e => { if (e.button === 0 && e.isPrimary) press(k) }}
    onClick={e => { if (!e.detail) { press(k); release() } }}>
    {k === '◉' ? <i className={s.ink} style={{ background: inks[color] }}/> : k === ' ' ? <i className={s.space}/> : k}
  </button>

  return <section className={s.room} aria-label="Carbon Copy" inert={!live} style={{ clipPath: p < .57 ? `inset(${100 * (1 - clamp((p - .45) / .12))}% 0 0)` : undefined, pointerEvents: live ? 'auto' : 'none' }}>
    <div className={s.machine} style={{ transform: `translateY(${-42 * zoom}%) scale(${1 + zoom * 1.15})` }}>
      <div className={s.roller}/>
      <div className={s.feed}>
        <div className={s.paper} style={{ transform: `translateY(${102 * (1 - clamp((p - .54) / .25)) ** 2}%)` }}>
          <canvas ref={card} aria-label={(custom ?? hello).map(a => a.letter).join('')}/>
          <a href={`mailto:${email}`} aria-label={email}/>
        </div>
      </div>
      <div className={s.deck}>
        {Array.from(keys, keycap)}
        <button onClick={back}>↖ Back</button>
        {keycap(' ')}
        <button onClick={save}>Save card ↓</button>
        <a href="/cv/natan-mokrzycki-draft.pdf" download>CV ↓</a>
      </div>
      <em>Carbon Copy</em>
    </div>
  </section>
}
