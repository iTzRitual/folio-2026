export type Hit = { key: number; time: number }

const colors = ['#18130f', '#3f2915', '#825023', '#ec8d29', '#ffcc54', '#fff1aa']

export function paint(canvas: HTMLCanvasElement, hit: Hit, still: boolean) {
  const ctx = canvas.getContext('2d')
  if (!ctx || !canvas.clientHeight) return
  const aspect = canvas.clientWidth / canvas.clientHeight
  const h = Math.max(64, Math.ceil(92 / aspect)), w = Math.round(h * aspect)
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
  const now = performance.now(), t = still ? 0 : now * .001
  const beat = still ? 0 : Math.max(0, 1 - (now - hit.time) / 490)
  const box = (x: number, y: number, width: number, height: number, color: number) => {
    ctx.fillStyle = colors[color]
    ctx.fillRect(Math.round(x), Math.round(y), width, height)
  }
  box(0, 0, w, h, 0)
  for (let i = 0; i < w / 6; i++) {
    const x = (i * 73 + 17) % w, y = 4 + (i * 31 + 9) % (h - 17)
    const glint = Math.sin(i * 5 + t * 1.8) > .84
    box(x, y, 1, 1, glint ? 5 : 2)
    if (glint) { box(x - 1, y, 3, 1, 4); box(x, y - 2, 1, 5, 4) }
  }
  for (let i = 0; i * 10 < w; i++) {
    const x = i * 10, peak = Math.abs(Math.sin(i * 4.7 + 4))
    const y = h - 8 - Math.floor(peak * 19 + beat * (5 + (i * 7 + hit.key) % 12))
    box(x, y - 5 - i % 9, 10, h, 1)
    if (i % 3 === 1) { box(x + 4, y - 13, 1, 13, 2); box(x + 4, y - 13, 1, 1, 4) }
    box(x, y, 9, h, 2); box(x + 1, y + 1, 7, h, 0)
    for (let j = y + 3; j < h - 1; j += 4) for (const k of [2, 5])
      box(x + k, j, 2, 2, Math.sin(x + j * 7 + k) > .3 ? 3 : 1)
  }

  ctx.save()
  ctx.translate(Math.floor(w / 2), h - 64)
  for (const side of [-1, 1]) {
    const x = side * (34 + Math.round(2 * Math.cos(t * 2))) - 3
    const y = 16 + Math.round(2 * Math.sin(t * 3 + side) - beat * 9)
    box(x, y, 4, 3, 4); box(x + 3, y - 6, 2, 8, 4); box(x + 5, y - 5, 3, 2, 4)
  }
  const bounce = Math.round(beat * 5 + Math.sin(t * 2))
  ctx.translate(0, -bounce)
  const bar = (width: number, y: number, height: number, color: number) => box(-width / 2, y, width, height, color)
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.scale(side, 1)
    for (const [x, y, width, height] of [[0, 6, 11, 3], [11, 8, 6, 3], [17, 10, 4, 4], [21, 14, 3, 5], [24, 19, 3, 14]])
      box(x, y, width, height, 4)
    for (let i = 0; i < 9; i++) {
      box(19 - i * 2, 10 + i * 2, i * 2 + 2, 2, 4)
      if (i > 1) box(23 - i * 2, 10 + i * 2, i * 2 - 4, 2, i < 6 ? 3 : 0)
    }
    box(22, 27, 7, 17, 3); box(23, 29, 8, 13, 4); box(27, 30, 2, 8, 5)
    ctx.restore()
  }
  bar(26, 17, 52, 4); bar(42, 21, 26, 4); bar(46, 26, 17, 4)
  bar(36, 44, 6, 4); bar(30, 49, 3, 4)
  bar(26, 19, 29, 0); bar(38, 21, 24, 0); bar(42, 27, 14, 0)
  bar(32, 43, 5, 0); bar(22, 47, 21, 0)
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.scale(side, 1)
    if (t % 4 > 3.78 || beat > .5) {
      box(6, 31, 8, 2, 4); box(8, 29, 4, 2, 4)
    } else {
      box(7, 27, 6, 10, 4); box(6, 29, 8, 6, 4); box(8, 28, 2, 3, 5)
    }
    box(12, 39, 2, 3, 3); box(16, 39, 2, 3, 3)
    box(20, 38, 13, 1, 5); box(20, 41, 8, 1, 5); box(28, 42, 5, 1, 5)
    box(1, 40, 4, 2, 4); box(5, 38, 2, 2, 4)
    ctx.restore()
  }
  bar(4, 36, 2, 5); bar(2, 38, 2, 4)
  if (beat > .15) { bar(6, 41, 4, 3); bar(4, 44, 2, 4) }
  ctx.translate(0, bounce)
  for (const side of [-1, 1]) {
    const x = side * 16 - 7, y = 56 - (side === (hit.key % 2 ? 1 : -1) ? Math.round(beat * 6) : 0)
    box(x, y, 14, 7, 4); box(x + 2, y - 2, 10, 2, 4); box(x + 2, y, 10, 5, 0)
    for (const k of [4, 8]) box(x + k, y + 3, 2, 4, 4)
  }
  ctx.restore()
  box(0, h - 1, w, 1, 3)
}
