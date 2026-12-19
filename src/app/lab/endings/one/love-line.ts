const ink = '#100d2b', cream = '#fff4cc', red = '#ff4259', gold = '#ffbd55', lilac = '#ab90dc'
const heart = [54, 127, 127, 62, 28, 8]
const letters = [[48,48,48,48,48,48,63,63], [30,63,51,51,51,51,63,30], [51,51,51,51,51,30,30,12],
  [63,63,48,62,62,48,63,63], [63,63,12,12,12,12,63,63], [51,51,59,63,63,55,51,51]]
const digits = [[7,5,5,5,7],[2,6,2,2,7],[7,1,7,4,7],[7,1,7,1,7],[5,5,7,1,1],
  [7,4,7,1,7],[7,4,7,5,7],[7,1,2,2,2],[7,5,7,5,7],[7,5,7,1,7]]
type Bird = { x: number; y: number; lane: number; speed: number; wait: number }
type Shot = { dx: number; dy: number; length: number; time: number; mail: number[] }

export function play(canvas: HTMLCanvasElement, reduced: boolean) {
  const bg = document.createElement('canvas')
  const screen = canvas.getContext('2d', { alpha: false })!
  let pen = screen, w = 0, h = 0, mid = 0, port = 0, ceiling = 0, time = 0
  let birds: Bird[] = [], shot: Shot | null = null, score = 0, bonus = 0, glow = 0
  const { round, floor, sin, cos, min, max } = Math
  function box(x: number, y: number, width: number, height: number, color: string) {
    pen.fillStyle = color
    pen.fillRect(round(x), round(y), width, height)
  }
  function stamp(x: number, y: number, shape: number[], color: string, size = 1, cols = 7) {
    shape.forEach((row, i) => {
      for (let j = 0; j < cols; j++) if (row & (1 << j)) box(x + (cols - 1 - j) * size, y + i * size, size, size, color)
    })
  }
  function logo() {
    const s = w < 220 ? 2 : 3, top = round(h * .12) - (s + 1) * 4
    for (const [i, id] of [0,1,2,3,0,4,5,3].entries()) {
      const x = mid + (i < 4 ? i * 7 - 33 : (i - 4) * 7 + 6) * s
      for (const layer of [6,4,2,0]) for (let y = 0; y < (s+1)*8; y++) {
        const row = letters[id][floor(y/(s+1))], left = x + round(((s+1)*4-y-layer)/5)
        const face = y < 4*(s+1) ? '#fffad4' : '#ffda8c'
        const color = [face,'#ff955b','#d73654','#581743'][layer/2]
        for (let j=0; j<6; j++) if (row & (32 >> j)) box(left+j*s, top+y+layer, s, layer ? 2 : 1, color)
      }
    }
  }
  function skyline() {
    let seed = 126
    const roll = (n: number) => floor((seed = seed * 16807 % 2147483647) / 2147483647 * n)
    const dusk = pen.createLinearGradient(0, 0, 0, h * .84)
    ;['#100c2b','#191449','#34206a','#603294','#d65094','#ffae66'].forEach((c,i) => dusk.addColorStop([0,.28,.5,.68,.84,.964][i],c))
    pen.fillStyle = dusk
    pen.fillRect(0, 0, w, h)
    for (let i = 0; i < w * .6; i++) box(roll(w), roll(h * .7), 1, 1, ['#8155a9','#574497','#bd8aba'][i%3])
    for (let i = 0; i < w / 12; i++) {
      const x = roll(w), y = h * .61 + roll(h * .18)
      for (let j = 0; j < 6; j++) box(x - roll(32), y + roll(5), 10 + roll(38), 1 + roll(2), '#ff88ae28')
    }
    for (let k = 0; k < 3; k++) {
      const color = ['#9b4285','#512d74','#271d54'][k]
      for (let x = -8; x < w;) {
        const width = 6 + roll(9+k*5), y = round(h * (.79 + k*.034) - roll(17) - 14 * Math.abs(x/mid - 1))
        box(x,y,width,h-y,color)
        box(x+3,y-3,width-5,4,color)
        if (!roll(3)) box(x+4,y-8,1,8,color)
        for (let u = x+2; u < x+width-2; u+=4) for (let v = y+3; v < h*.9; v+=4)
          if (!roll(3)) box(u,v,2,2, ['#ff9977','#fd7087','#ffc777','#ae6ca0'][roll(4)])
        x += width + roll(3)
      }
    }
    for (const side of [-1,1]) {
      const x = mid + side * round(mid * .84), y = round(h*.59)
      box(x-1,y,3,h-y,ink)
      for (const dy of [4,10]) {
        box(x-9,y+dy,19,2,ink)
        for (const dx of [-7,7]) box(x+dx,y+dy-2,2,2,ink)
        for (let i = 0; i <= mid; i++) {
          const sag = 1 - (i/(x-mid)) ** 2
          box(mid+i*side,y+dy+min(.138*h,mid*.36)*Math.abs(sag),1,1,ink)
        }
      }
      box(x,y-2,1,1,red)
    }
    box(0, h*.88, w, h, ink)
    for (let x = 0; x < w; x+=12) box(x, h*.89 - roll(7), 13, 9, ink)
    logo()
  }
  function post(x: number, y: number, flap: number) {
    for (const sign of [-1,1]) for (let i = 0; i < 11; i++) {
      const u = x + sign * (7+i), v = y - 3 + round(i * flap) - floor(i/4), depth = 9 - floor(i*.7)
      box(u,v-1,1,depth+2,ink)
      box(u,v,1,depth,lilac)
      box(u,v,1,depth - (i%3 ? 2 : 3),cream)
    }
    box(x-9,y-6,19,13,ink)
    box(x-8,y-5,17,11,'#ffd392')
    box(x-8,y-5,17,9,cream)
    for (let i = -8; i <= 8; i++) {
      const v = y-round(Math.abs(i)*.56)
      box(x+i,v,1,2,'#ee9867')
      box(x+i,v-1,1,1,'#fffef2')
    }
    stamp(x-3,y-2,heart,'#b93654')
    stamp(x-3,y-3,heart,red)
    box(x-2,y-3,1,1,cream)
  }
  function controller(y: number, look: number) {
    for (const sign of [-1,1]) {
      const slab = (x: number, dy: number, a: number, b: number, c: string) => box(mid+(sign>0 ? x : -x-a),y+dy,a,b,c)
      slab(11,-14,12,4,ink); slab(13,-13,8,2,lilac)
      for (let i = 0; i < 14; i++) {
        const a = [0,0,0,0,0,0,0,0,0,0,12,15,17,20][i], b = [23,26,28,29,30,30,31,31,32,32,32,32,31,29][i]
        slab(a,i*2-12,b-a,2,ink)
        if (i && i < 13) slab(a+(a?2:0),i*2-12,b-a-(a?4:2),2,i>9 ? '#8066b6' : lilac)
        if (i && i < 12) slab(a+(a?3:0),i*2-12,b-a-(a?6:3),2,i===1 ? '#fffef3' : i<8 ? cream : i===8 ? '#ffc990' : a ? '#e5c4db' : '#8066b6')
      }
      slab(7,1,4,2,'#ff977d')
      const pupil = mid + sign * 5 + look
      if (glow>.3 || time%4.5>4.35) {
        box(pupil-2,y-3,4,2,ink); box(pupil-1,y-4,2,1,ink)
      } else {
        box(pupil-2,y-5,4,6,ink); box(pupil-1,y-4,2,2,cream)
      }
    }
    box(mid-28,y-4,14,6,'#76599e'); box(mid-24,y-8,6,14,'#76599e')
    box(mid-27,y-4,12,4,ink); box(mid-23,y-8,4,12,ink)
    for (const [x,v,c] of [[16,-1,red],[22,-6,gold],[23,1,'#46cfca']] as const) {
      box(mid+x-1,y+v+1,7,5,ink); box(mid+x,y+v,5,7,ink)
      box(mid+x,y+v+1,5,4,c); box(mid+x+1,y+v+1,2,1,cream)
    }
    box(mid-2,y+1,4,glow>0 ? 4 : 2,ink)
    box(mid-1,y+1,2,glow>0 ? 3 : 1,glow>0 ? red : cream)
    if (glow) box(mid-1,y+1,2,1,ink)
    box(mid-5,y-14,10,3,ink); box(mid-3,y-14,6,2,gold)
  }
  let focus = 1, aim: { x: number; y: number } | null = null, frame = 0, last = 0, started = false
  function resize() {
    const scale = min(canvas.clientWidth / 174, canvas.clientHeight / 270)
    if (!scale) return
    const width = 2 * round(canvas.clientWidth / scale / 2), height = round(canvas.clientHeight / scale)
    if (w === width && h === height) return
    w = canvas.width = bg.width = width
    h = canvas.height = bg.height = height
    mid = w/2; port = round(h * .82) - 14; ceiling = round(h * (w/h < .75 ? .28 : .316))
    pen = bg.getContext('2d')!
    skyline()
    pen = screen
    shot = aim = null
    const count = Math.ceil(w / 285), lanes = count === 1 ? 4 : 3
    birds = Array.from({ length: lanes * count }, (_, i) => {
      const row = i % lanes, lane = ceiling + 10 + (port-ceiling-30) * row / (lanes-1)
      const offset = (count === 1 ? [.28,.71,.37,.77] : [.47,.82,.22])[row]
      return { x: w * (floor(i / lanes) + offset) / count, y: lane, lane, speed: (row%2 ? -1 : 1)*(24+row*6), wait: 0 }
    })
  }
  function target() {
    if (aim && aim.y < port-5) return aim
    for (let i=0; i<birds.length; i++) {
      const b = birds[focus % birds.length]
      if (b.wait <= 0 && b.x > 0 && b.x < w) return b
      focus++
    }
    return { x: mid, y: ceiling }
  }
  function fire() {
    if (shot || canvas.tabIndex < 0 || !w) return
    started = true
    const { x, y } = target(), length = Math.hypot(x-mid, y-port)
    const dx = (x-mid)/length, dy = (y-port)/length
    shot = { dx, dy, length: min((port-ceiling)/-dy, (mid+5)/Math.abs(dx)), time: 0, mail: [] }
  }
  function cable(s: Shot, dt: number) {
    s.time += dt
    const t = max(0,min(s.time/.16, 1, (.51-s.time)/.27)), reach = s.length * t
    const x = (d: number) => mid+s.dx*d, y = (d: number) => port+s.dy*d
    for (const b of birds) {
      const d = (b.x-mid)*s.dx + (b.y-port)*s.dy
      if (b.wait<=0 && d>0 && d<reach+6 && Math.abs((b.x-mid)*s.dy-(b.y-port)*s.dx)<12) {
        b.wait = 1.45
        s.mail.push(d)
      }
    }
    for (const r of [2,1,0]) for (let d=0; d<reach; d++)
      box(x(d)-r,y(d)-r,r*2+1,r*2+1,r===2 ? ink : r===1 ? red : gold)
    box(x(reach)-3,y(reach)-3,7,7,ink)
    box(x(reach)-2,y(reach)-2,5,5,cream)
    const pull = min(1,(.51-s.time)/.27)
    for (const d of s.mail) post(x(d*pull), y(d*pull), .45)
    if (s.time >= .51) {
      shot = null
      if (!s.mail.length) return
      bonus = s.mail.length ** 2
      score += bonus
      glow = .65
    }
  }
  function draw(now: number) {
    const dt = min(.04,(now-last)/1000)
    last = now
    frame = requestAnimationFrame(draw)
    if (!w) return
    if (!reduced || started) time += dt
    glow = max(0,glow-dt)
    pen.drawImage(bg,0,0)
    for (let i=0; i<w/13; i++) {
      const x = (i*117+29)%w, y = (i*59+11)%round(h*.69)
      if (sin((reduced ? 0 : time*2)+i*17) > .6) stamp(x,y,[2,7,2],cream,1,3)
    }
    const size = (w<220 ? 2 : 3) + Number(glow>.42 && !reduced), top = round(h*.12)
    stamp(mid-3.5*size,top-3*size+3,heart,'#a72c57',size)
    stamp(mid-3.5*size,top-3*size,heart,red,size)
    box(mid-2.5*size,top-2*size,size*1.6|0,size,'#ffb37d')
    for (const [i,b] of birds.entries()) {
      b.wait -= dt
      b.x = (b.x + 18 + b.speed * (reduced && !started ? 0 : dt) + w+36)%(w+36)-18
      b.y = b.lane + 4*sin(i*7+time*2.7)
      if (b.wait<=0) post(b.x,b.y,reduced ? -.4 : sin(time*13+i)*.57)
      else if (b.wait < .25) stamp(b.x-2,b.y-2,[4,4,31,4,4],gold,1,5)
    }
    const { x, y } = target()
    if (shot) cable(shot,dt)
    else {
      for (let i=0; i<5; i++) {
        const d = (i + (reduced ? 0 : time*2%1)) / 6
        box(mid+(x-mid)*d,port+(y-port)*d,2,2,cream)
      }
      for (const a of [-1,1]) for (const b of [-1,1]) {
        box(x+a*16-2,y+b*11,5,1,gold)
        box(x+a*18,y+b*11-(b>0?3:0),1,4,gold)
      }
    }
    const bounce = reduced ? 0 : shot ? sin(shot.time*16)*2 : sin(time*4)-glow*4
    controller(port+14+bounce,round((x-mid)/mid*2))
    const bottom = round(h*.935)-5, total = String(score).padStart(4,'0')
    stamp(mid-24,bottom-1,heart,glow ? gold : red,2)
    for (let i=0; i<total.length; i++) stamp(mid-6+i*8,bottom,digits[+total[i]],cream,2,3)
    if (glow) {
      const y = port - 12 + (reduced ? 0 : (glow-.65)*36)
      if (!reduced) for (let i = 0; i < 5; i++) {
        const r = (1-glow)*44, angle = i*.72+.14
        stamp(mid+cos(angle)*r-3,port-sin(angle)*r,heart,i%2 ? red : gold)
      }
      stamp(mid-11,y,[2,7,2],gold,2,3)
      String(bonus).split('').forEach((n,i) => stamp(mid-2+i*8,y-2,digits[+n],cream,2,3))
    }
  }
  function point(e: PointerEvent) {
    const bounds = canvas.getBoundingClientRect()
    aim = { x: (e.clientX-bounds.left)*w/bounds.width, y: (e.clientY-bounds.top)*h/bounds.height }
  }
  function key(e: KeyboardEvent) {
    if (canvas.tabIndex < 0 || e.altKey || e.ctrlKey || e.metaKey || (e.target !== canvas && e.target !== document.body)) return
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      aim = null
      focus = (focus + birds.length + (e.key === 'ArrowLeft' ? -1 : 1)) % birds.length
    } else if (e.key === ' ' || e.key === 'Enter') fire()
    else return
    e.preventDefault()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  frame = requestAnimationFrame(draw)
  canvas.onpointermove = point
  canvas.onpointerup = e => { if (!e.button && e.isPrimary) { point(e); fire() } }
  canvas.onpointerleave = () => { aim = null }
  window.addEventListener('keydown', key)
  return () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    window.removeEventListener('keydown', key)
    canvas.onpointermove = canvas.onpointerup = canvas.onpointerleave = null
  }
}
