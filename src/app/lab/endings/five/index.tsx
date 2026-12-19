'use client'

import { useLayoutEffect, useRef } from 'react'
import styles from './carry.module.css'

type Props = { progress: number; reduced: boolean; back: () => void }
const chalk = '#fff9e6', volt = '#e0ff36', ink = '#09143f'
const mail = 'hello@natanmokrzycki.com'
const clamp = (x: number, max = 1) => Math.max(0, Math.min(max, x))

function print(c: CanvasRenderingContext2D, w: number, h: number) {
  function hare(x: number, y: number, width: number) {
    c.save()
    c.translate(x, y)
    c.scale(width / 410, width / 410)
    c.fillStyle = volt
    c.fill(new Path2D('M0 113L150 98L131 119ZM23 148L121 133L113 151ZM2 181L107 165L95 181Z'))
    c.fillStyle = chalk
    c.fill(new Path2D('M307 62Q220 29 159 0Q181 53 273 76L166 49Q202 97 268 88C219 126 186 63 130 112Q106 96 94 118Q91 138 115 139Q116 158 94 183L40 205Q14 215 10 238L114 212L172 177Q147 195 136 220L101 245Q85 252 83 269L158 239Q189 201 225 160Q253 151 281 132L319 150L365 135Q382 132 388 145Q397 124 370 119L325 125L311 109Q339 116 364 98Q390 100 398 86L377 62Q347 40 315 59Q246 2 196 8Q217 30 307 62Z'))
    c.fill(new Path2D('M234 162L254 152L277 172L314 163Q337 161 338 185Q329 176 311 182L267 198Z'))
    c.fillStyle = ink
    c.fill(new Path2D('M349 72L366 69Q360 84 349 72M155 168Q178 124 224 145Q188 136 155 168'))
    c.restore()
  }
  function type(text: string, x: number, y: number, width: number) {
    c.save()
    c.translate(x, y)
    c.transform(1, 0, -.22, 1, 0, 0)
    c.font = '900 100px Arial, sans-serif'
    c.letterSpacing = '-5px'
    const s = width / c.measureText(text).width
    c.scale(s, s)
    c.fillStyle = c.strokeStyle = chalk
    c.lineWidth = 3
    c.strokeText(text, 0, 0)
    c.fillText(text, 0, 0)
    c.restore()
  }
  const compact = h > w * .46
  const size = Math.min(w * .83, h * (compact ? 1.05 : 2.67))
  c.save()
  c.translate((w - size) / 2, h / 2)
  c.scale(size / 1000, size / 1000)
  if (compact) {
    hare(137, -351, 785)
    type('Natan Mokrzycki', -10, 298, 990)
  } else {
    hare(-10, -134, 408)
    type('Natan', 445, -33, 325)
    type('Mokrzycki', 407, 103, 566)
    c.fillStyle = volt
    c.fill(new Path2D('M800 -35l43 -95h41l-43 95ZM858 -35l43 -95h41l-43 95ZM916 -35l43 -95h41l-43 95Z'))
  }
  c.restore()
}

function sew(w: number, h: number, u: number, side: number) {
  const panel = document.createElement('canvas')
  const bleed = Math.ceil(.14 * u)
  panel.width = w
  panel.height = h + bleed
  const c = panel.getContext('2d')!
  c.fillStyle = '#143bd5'
  c.fillRect(0, side < 0 ? 0 : bleed, w, h)
  if (side < 0) print(c, w, h - u * .86)
  c.translate(0, side < 0 ? h : bleed)
  c.scale(u, u * side)
  const band = (y: number, depth: number, colors: string[]) => {
    const g = c.createLinearGradient(0, y, 0, y + depth)
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
    c.fillStyle = g
    c.fillRect(0, y, w / u, depth)
  }
  band(0, .84, ['#020519','#02071e','#081038','#152673','#202f84','#0b1553','#00062e'])
  band(.75, .32, ['#070f48','#436aff','#224eea','#123ade00'])
  c.setLineDash([.09, .055])
  for (const [y, color] of [[.595, '#030c44'], [.58, '#607bf3'], [.93, '#081faa'], [.916, '#6782ff']] as const) {
    c.strokeStyle = color
    c.lineWidth = .019
    c.beginPath(); c.moveTo(0, y); c.lineTo(w / u, y); c.stroke()
  }
  c.setLineDash([])
  c.resetTransform()
  const pixels = c.getImageData(0, 0, w, panel.height)
  const data = pixels.data
  for (let y = 0, i = 0; y < panel.height; y++) {
    const v = (side < 0 ? h - y : y - bleed) / u
    const fold = Math.sin(v * 1.6) * .17 + v * .31
    for (let x = 0; x < w; x++, i += 4) {
      const t = x / u + side * 4
      const a = Math.sin(t * 3 + fold) + Math.cos(t * 5.1 - v) * .4
      const b = Math.sin(t * 11 + a * 2 + v * .75)
      const weave = ((x + (y >> 1)) % 3 === 0 ? -.087 : .032) + (y % 2 ? .03 : -.03)
      const k = .96 + weave + (Math.random() - .5) * .22 + .1 * a + .09 * b / (1 + v * .7)
      const shine = 19 * Math.max(0, a * .74 + b * .27) ** 4
      for (let j = i; j < i + 3; j++) data[j] = data[j] * k + shine
    }
  }
  c.putImageData(pixels, 0, 0)
  c.translate(0, side < 0 ? h : bleed)
  c.scale(u, u * side)
  const metal = c.createLinearGradient(0, -.12, 0, .345)
  ;['#546380','#fff','#acb9cc','#3d465c','#f0f5ff','#909bac','#263451'].forEach((v, i) => metal.addColorStop(i / 6, v))
  c.fillStyle = metal
  const teeth = new Path2D()
  for (let x = side * .11 - .44; x < w / u + .3; x += .44) {
    teeth.roundRect(x, -.115, .193, .38, .065)
    teeth.roundRect(x - .083, .15, .36, .19, .035)
  }
  c.strokeStyle = '#020820'; c.lineWidth = .025
  c.stroke(teeth); c.fill(teeth)
  return panel
}

export default function CarryOn({ progress, reduced, back }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const update = useRef<(p: number, reduced: boolean) => void>(() => {})
  const active = reduced || progress >= .65
  useLayoutEffect(() => {
    const el = root.current!, canvas = el.querySelector('canvas')!, grip = el.querySelector('button')!
    const ctx = canvas.getContext('2d')!, ribbon = grip.querySelector('g')!
    let w = 0, h = 0, u = 0, ratio = 1, end = 0, x = 0, p = 0, still = false
    let shift = 0, speed = 0, angle = 0, spin = 0, drag: number | null = null, frame = 0
    let panels: HTMLCanvasElement[]
    function paint() {
      const next = end - (1 - p) ** 2.6 * (end + h + u * 2) - shift
      spin += still ? 0 : Math.max(-12, Math.min(12, (next - x) / u * 9))
      x = next
      grip.style.left = x / ratio + 'px'
      el.style.setProperty('--reveal', String(clamp((x / end - .69) * 6)))
      ctx.clearRect(0, 0, w, h * 2)
      const split = x === end ? w : Math.max(0, Math.floor(x))
      const open = clamp((end - x) / (u * 1.5))
      panels.forEach((panel, i) => {
        const y = i ? h * 2 - panel.height : 0
        if (split) ctx.drawImage(panel, 0, 0, split, panel.height, 0, y, split, panel.height)
        for (let a = split; a < w; a += 2) {
          const gap = Math.round((Math.hypot(a - x, u * 1.6) - u * 1.6) * open)
          if (gap > panel.height) break
          ctx.drawImage(panel, a, 0, 2, panel.height, a, y + (i ? gap : -gap), 2, panel.height)
        }
      })
    }
    function tick() {
      frame = 0
      if (drag === null && (shift || speed)) {
        speed = (speed - shift * .093) * .78
        shift = Math.max(0, shift + speed)
        if (!shift || shift < .2) shift = speed = 0
        paint()
      }
      spin = (spin - angle * .094) * .87
      angle = Math.max(-67, Math.min(67, angle + spin))
      if (Math.abs(spin) + Math.abs(angle) < .05) angle = spin = 0
      ribbon.setAttribute('transform', 'rotate(' + angle + ')')
      if (angle || (drag === null && shift)) frame = requestAnimationFrame(tick)
    }
    function wake() { if (!frame) frame = requestAnimationFrame(tick) }
    function resize() {
      if (!el.clientWidth || !el.clientHeight) return
      ratio = Math.min(2, window.devicePixelRatio, 1800 / el.clientWidth, 1900 / el.clientHeight)
      if (w === Math.round(el.clientWidth * ratio) && h === Math.ceil(el.clientHeight * ratio / 2)) return
      canvas.width = w = Math.round(el.clientWidth * ratio)
      h = Math.ceil(el.clientHeight * ratio / 2)
      canvas.height = h * 2
      u = Math.max(1, Math.min(86 * ratio, w * .128, h * .19))
      end = w - Math.max(u, w * .085)
      el.style.setProperty('--unit', u / ratio + 'px')
      panels = [-1, 1].map(side => sew(w, h, u, side))
      paint()
    }
    update.current = (value, reduce) => {
      still = reduce
      p = reduce ? 1 : clamp(value / .94)
      if (still || value < .65) shift = speed = angle = spin = 0
      paint(); wake()
    }
    grip.onpointerdown = e => {
      grip.setPointerCapture(e.pointerId)
      drag = e.clientX * ratio + shift
      speed = 0
    }
    grip.onpointermove = e => {
      if (drag === null) return
      shift = clamp(drag - e.clientX * ratio, end - u)
      paint(); wake()
    }
    grip.onlostpointercapture = () => { drag = null; if (still) { shift = 0; paint() } wake() }
    grip.onclick = e => { if (!still && (!e.detail || shift < 3)) { speed = w * .21; wake() } }
    grip.onpointerenter = () => { if (!still) { spin -= 6; wake() } }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    return () => { observer.disconnect(); cancelAnimationFrame(frame) }
  }, [])
  useLayoutEffect(() => update.current(progress, reduced), [progress, reduced])
  return <div ref={root} className={styles.bag} inert={!active}>
    <canvas aria-hidden="true" />
    <nav aria-label="Contact">
      <a href={'mailto:' + mail}>{mail} <span>↗</span></a>
      <a download href="/cv/natan-mokrzycki-draft.pdf"><span>↓</span> Download CV</a>
      <a href="#" onClick={e => { e.preventDefault(); back() }}><span>↖</span> Back to studio</a>
    </nav>
    <button type="button" aria-label="Peek inside the bag" disabled={reduced}>
      <svg viewBox="-110 -85 220 310" aria-hidden="true">
        <defs>
          <linearGradient id="carry-chrome" x2=".22" y2="1">
            {['#51617b','#fff','#aab8ca','#eef5fa','#7685a1','#32394b','#a1b0c2','#fff','#7e8ba6'].map((stopColor,i) => <stop key={i} offset={i/8} stopColor={stopColor}/>)}
          </linearGradient>
          <pattern id="carry-check" width="32" height="32" patternUnits="userSpaceOnUse"><path fill={ink} d="M0 0h16v16H0ZM16 16h16v16H16Z"/></pattern>
        </defs>
        <path fill="url(#carry-chrome)" stroke="#dfe8ff" strokeWidth="3" d="M-91 -29Q-91 -39 -80 -39H-45C-5 -39 7 -68 54 -63Q97 -57 97 0T54 63C7 68 -5 39 -45 39H-80Q-91 39 -91 29Z"/>
        <g>
          <path fill="url(#carry-chrome)" stroke="#c7d1dc" strokeWidth="3" fillRule="evenodd" d="M-25 -16Q0 -30 25 -16L42 94Q44 108 30 108H-30Q-44 108 -42 94ZM-11 0L-16 45H16L11 0ZM-25 66V92H25V66Z"/>
          <rect x="-32" y="80" width="64" height="139" rx="8" fill={volt}/>
          <rect x="-32" y="160" width="64" height="48" fill="url(#carry-check)"/>
          <path d="M20 120h-40m18 -18 -18 18 18 18" stroke={ink} strokeWidth="8" fill="none"/>
        </g>
        <rect x="-56" y="-13" width="112" height="26" rx="12" fill="url(#carry-chrome)" stroke="#68758b" strokeWidth="2"/>
      </svg>
    </button>
  </div>
}
