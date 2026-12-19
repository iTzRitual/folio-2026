'use client'

import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import styles from './pond.module.css'

const { sin, cos, PI, min, max } = Math
const ease = (x: number) => (x = min(1, max(0, x)), x * x * (3 - 2 * x))
const random = (seed: number) => () => (seed = seed * 16807 % 2147483647) / 2147483647

function paint(koi: boolean, gold = false) {
  const canvas = document.createElement('canvas')
  canvas.width = koi ? 1200 : 128
  canvas.height = koi ? 600 : 128
  const c = canvas.getContext('2d')!, rand = random(17)
  if (!koi) {
    const glow = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    ;['#fff', '#fff4bd', '#ffac50a0', '#ff5e281e', '#ff521000'].forEach((v, i) => glow.addColorStop([0,.09,.16,.46,1][i], v))
    c.fillStyle = glow
    c.fillRect(0, 0, 128, 128)
  } else {
    c.translate(0, 300)
    const circle = (x: number, y: number, r: number, color: string) => {
      c.fillStyle = color
      c.beginPath(); c.arc(x, y, r, 0, PI * 2); c.fill()
    }
    const fin = (x: number, y: number, length: number, span: number) => {
      c.save(); c.translate(x,y); c.scale(length / 400, span / 200)
      const silk = c.createLinearGradient(0,0,410,0)
      silk.addColorStop(0, gold ? '#ffb326' : '#f74619')
      silk.addColorStop(.52,'#ffe79ca8'); silk.addColorStop(1,'#fffae325')
      c.fillStyle = silk
      c.fill(new Path2D('M0 0 C135 8 160 204 400 190 C235 137 240 -28 0 -12Z'))
      for (let i=0; i<26; i++) {
        const f = i / 25
        c.strokeStyle = `rgba(255,244,198,${.16 + rand() * .52})`
        c.lineWidth = .55 + rand() * 1.5
        c.beginPath(); c.moveTo(0, -12*f)
        c.bezierCurveTo(135+105*f, 8-36*f, 160+75*f, 204-67*f, 390+12*sin(i), 188)
        c.stroke()
      }
      c.restore()
    }
    for (const s of [-1,1]) {
      fin(740, -s*4, 452, s*186); fin(498, s*55, 210, s*102); fin(190, s*76, 291, s*188)
      c.strokeStyle = '#ffdb91'; c.lineWidth = 2
      c.stroke(new Path2D(`M25 ${s*35} Q4 ${s*78} 115 ${s*124}`))
    }
    c.save()
    c.clip(new Path2D('M8 0 C8 -88 137 -135 324 -114 S655 -30 830 -25 L830 25 C655 30 511 93 324 114 S8 88 8 0'))
    c.fillStyle = gold ? '#ffb12b' : '#fff3d4'; c.fillRect(0,-150,840,300)
    for (const [x,y,r] of [[99,-10,54],[259,66,79],[320,-48,66],[472,-62,68],[531,20,42],[695,20,39]]) {
      for (let i=0; i<72; i++) {
        const a = rand()*PI*2, d = rand()*r
        circle(x+d*cos(a), y+d*sin(a), r*(.19+rand()*.32), gold ? '#fff1aa' : i%5 ? '#fc3912' : '#e72a0f')
      }
    }
    for (let j=-8; j<=8; j++) for (let x=189+(j%2)*10; x<830; x+=20) {
      c.strokeStyle = `rgba(146,49,21,${rand()*.25})`; c.lineWidth = 1.6
      c.beginPath(); c.arc(x, j*16, 13, -1.08, 1.08); c.stroke()
      circle(x+9, j*16-4, rand()*3, '#fffdd68a')
    }
    const shade = c.createLinearGradient(0,-120,0,120)
    ;['#84243ebb','#ffad5733','#fffad070','#ffcb8400','#94294177','#230f34db'].forEach((v,i) => shade.addColorStop(i/5,v))
    c.fillStyle = shade; c.fillRect(0,-130,850,260); c.restore()
    for (const s of [-1,1]) {
      c.lineWidth = 3; c.strokeStyle = '#9b372b80'
      c.stroke(new Path2D(`M164 ${s*18} Q213 ${s*84} 133 ${s*111}`))
      circle(78,s*74,16,'#ffc450'); circle(78,s*74,11,'#211632'); circle(74,s*74-4,4,'#fff')
    }
    fin(284,0,317,-36)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

export default function SkyPond({progress, reduced, back}: {progress:number; reduced:boolean; back:()=>void}) {
  const viewport = useRef<HTMLCanvasElement>(null)
  const [software, setSoftware] = useState(false)
  const p = reduced ? 1 : progress, flight = ease((p-.43)/.51), enter = ease((p-.52)/.36)
  const visible = p > .43
  useEffect(() => {
    if (!visible) return
    const canvas = viewport.current!
    const fallback = () => setSoftware(true)
    const gl = software || document.querySelector('[data-renderer-status="failed"]') ? null :
      canvas.getContext('webgl2', {alpha:true, antialias:true})
    const renderer = gl ? new T.WebGLRenderer({canvas, context:gl, alpha:true, antialias:true}) : null
    const paper = renderer ? null : canvas.getContext('2d')
    canvas.addEventListener('webglcontextlost', fallback)
    const world = new T.Scene(), camera = new T.OrthographicCamera(0,1,0,1,.1,100)
    camera.position.z = 10
    const maps = [paint(true), paint(true,true), paint(false)]
    const school = [1,.51,.31].map((scale,i) => {
      const mesh = new T.Mesh(new T.PlaneGeometry(1,1,80,1), new T.MeshBasicMaterial({
        map: maps[i%2], transparent:true, side:T.DoubleSide, depthWrite:false, opacity:1-i*.18
      }))
      mesh.material.forceSinglePass = true
      mesh.frustumCulled = false; mesh.renderOrder = 3-i; world.add(mesh)
      return {mesh, scale, spine:Array.from({length:81}, () => new T.Vector2())}
    })
    const specks = new Float32Array(220*3), rand = random(21)
    const dust = new T.Points(new T.BufferGeometry(),new T.PointsMaterial({map:maps[2], transparent:true, blending:T.AdditiveBlending, depthWrite:false, sizeAttenuation:false}))
    dust.geometry.setAttribute('position',new T.BufferAttribute(specks,3))
    dust.frustumCulled = false; dust.renderOrder = 4; world.add(dust)
    const stars = Array.from({length:220}, () => [rand(),rand(),rand()])
    const pool = Array.from({length:16}, () => {
      const light = new T.Sprite(new T.SpriteMaterial({map:maps[2], side:T.DoubleSide, blending:T.AdditiveBlending, depthWrite:false}))
      const ring = new T.Mesh(new T.RingGeometry(.983,1,80),new T.MeshBasicMaterial({color:0xffcb82, side:T.DoubleSide, transparent:true, depthWrite:false}))
      light.renderOrder = ring.renderOrder = 5; world.add(light,ring)
      return {light,ring,born:-10}
    })
    let w=0, h=0, id=0, last=0, time=0, index=0, active=pool[0]
    const simulate = (dt:number, init=false) => {
      const size = min(w*.91,h*.86), age = time-active.born
      school.forEach(({mesh,scale,spine}, i) => {
        const length = size*scale, phase = time*(.39+i*.083)+[.57,3.54,4.32][i]
        const x = w*.5 + min(w*.344,h*.53)*sin(phase), y = h*(.367-(.176+i*.022)*cos(phase))
        const lead = init ? 0 : (1-ease((age-1.6)/2.8))*(1-i*.12), head = spine[0]
        const speed = reduced || init ? 1 : 1-Math.exp(-dt*(lead ? 3.9 : 6))
        head.x += (x+(active.light.position.x-x)*lead-head.x)*speed
        head.y += (y+(active.light.position.y-y)*lead-head.y)*speed
        const pos = mesh.geometry.attributes.position
        let a = Math.atan2(spine[1].y-head.y,spine[1].x-head.x)
        let px = head.x, py = head.y
        for (let j=0; j<=80; j++) {
          const point = spine[j], u = j/80
          if (j) {
            const turn = Math.atan2(point.y-spine[j-1].y,point.x-spine[j-1].x)-a
            a += max(-.046,min(.046,Math.atan2(sin(turn),cos(turn))))
            point.set(spine[j-1].x+cos(a)*length/80,spine[j-1].y+sin(a)*length/80)
          }
          const angle = a+u*u*.85*sin(u*8-time*3.4+i)
          if (j) { px+=cos(angle)*length/80; py+=sin(angle)*length/80 }
          const half = length*(.25+.026*sin(time*4+u*5))
          pos.setXYZ(j,px+sin(angle)*half,py-cos(angle)*half,0)
          pos.setXYZ(j+81,px-sin(angle)*half,py+cos(angle)*half,0)
        }
        pos.needsUpdate = true
      })
    }
    function drawFlat(c: CanvasRenderingContext2D) {
      c.clearRect(0,0,w,h)
      for (let i=school.length-1;i>=0;i--) {
        const {mesh}=school[i], pos=mesh.geometry.attributes.position
        const bitmap=maps[i%2].image as HTMLCanvasElement
        c.globalAlpha=mesh.material.opacity
        for (let j=79;j>=0;j--) {
          const x=pos.getX(j), y=pos.getY(j)
          const dx=pos.getX(j+81)-x, dy=pos.getY(j+81)-y
          const a=pos.getX(j+1)-x, b=pos.getY(j+1)-y
          const bendX=pos.getX(j+82)-x-dx-a, bendY=pos.getY(j+82)-y-dy-b
          for (let k=0;k<3;k++) {
            const v=(k+.5)/3
            c.setTransform(a+bendX*v,b+bendY*v,dx,dy,x,y)
            c.drawImage(bitmap,j*15,k*200,15,200,0,k/3,1.22,.336)
          }
        }
        c.resetTransform()
      }
      const glow=maps[2].image as HTMLCanvasElement
      c.globalAlpha=1
      for(let j=0;j<specks.length;j+=3) c.drawImage(glow,specks[j]-5,specks[j+1]-5,10,10)
      for (const {light} of pool) {
        const r=light.scale.x/2
        if (r>0) c.drawImage(glow,light.position.x-r,light.position.y-r,2*r,2*r)
      }
    }
    function draw(now:number) {
      const dt = last ? min((now-last)/1000,.05) : 0
      last=now; time+=dt; simulate(dt)
      stars.forEach(([x,y,z],i) => {
        specks[i*3] = x*w + 17*sin(time*.45+i)
        specks[i*3+1] = ((1+y-time*(.006+z*.016)%1)%1)*h
        specks[i*3+2] = 1
      })
      dust.geometry.attributes.position.needsUpdate = true
      pool.forEach(({light,ring,born}) => {
        const age = time-born, r = (reduced ? .12 : age*.22)*min(w,h)
        light.scale.setScalar(min(w,h)*.15*(1-ease(age/1.6)))
        ring.scale.setScalar(r); ring.material.opacity = .68*(1-ease(age/1.5))
      })
      if (renderer) renderer.render(world,camera)
      else if (paper) drawFlat(paper)
      if (!reduced) id=requestAnimationFrame(draw)
    }
    function resize() {
      w=camera.right=canvas.clientWidth; h=camera.bottom=canvas.clientHeight
      camera.updateProjectionMatrix()
      if (renderer) { renderer.setPixelRatio(min(devicePixelRatio,2)); renderer.setSize(w,h,false) }
      else { canvas.width=w; canvas.height=h }
      dust.material.size=min(w,h)*.022
      const start = time
      for (let j=120;j>=0;j--) {time=start-j/24; simulate(1/24,true)}
      if (reduced) draw(0)
    }
    function feed(e:PointerEvent) {
      if (e.type==='pointermove' && (!e.buttons || time-active.born<.064)) return
      if (reduced) active.born=-10
      active=pool[index++%pool.length]; active.born=time
      active.light.position.set(e.clientX,e.clientY,1); active.ring.position.copy(active.light.position)
      if (reduced) draw(0)
    }
    resize(); if (!reduced) id=requestAnimationFrame(draw)
    canvas.addEventListener('pointerdown',feed); canvas.addEventListener('pointermove',feed)
    window.addEventListener('resize',resize)
    return () => {
      cancelAnimationFrame(id); window.removeEventListener('resize',resize)
      canvas.removeEventListener('pointerdown',feed); canvas.removeEventListener('pointermove',feed)
      for (const item of world.children as (T.Mesh<T.BufferGeometry,T.Material>|T.Sprite|T.Points<T.BufferGeometry,T.PointsMaterial>)[]) {
        item.geometry.dispose(); item.material.dispose()
      }
      canvas.removeEventListener('webglcontextlost', fallback)
      maps.forEach(map=>map.dispose()); renderer?.dispose()
    }
  },[visible,reduced,software])
  return <section className={styles.pond} aria-label="Sky Pond" inert={p<.65} style={{opacity:ease((p-.43)/.22),pointerEvents:p>=.65?'auto':'none'}}>
    <div className={styles.moon} style={{transform:`translate(-50%,${30-flight*80}%) scale(${.5+flight*.5})`}} />
    <div className={styles.city} style={{opacity:ease((p-.56)/.16),transform:`translateY(${flight*24}%) scale(${1.12-.12*flight})`}} />
    <canvas key={Number(software)} ref={viewport} className={styles.water} aria-label="Tap or drag to feed the koi" style={{opacity:enter,transform:`translateY(${(ease((p-.48)/.17)-1)*40}%)`}} />
    <nav className={styles.nav} style={{opacity:ease((p-.55)/.1)}}>
      <button onClick={back} type="button">← Back to studio</button>
      <a href="/cv/natan-mokrzycki-draft.pdf" download>Download CV ↓</a>
    </nav>
    <a className={styles.contact} href="mailto:hello@natanmokrzycki.com" style={{opacity:ease((p-.55)/.1),transform:`translateY(${(1-flight)*30}%)`}}>
      <span>Drop me a line.</span>
      <strong>hello@natanmokrzycki.com ↗</strong>
    </a>
  </section>
}
