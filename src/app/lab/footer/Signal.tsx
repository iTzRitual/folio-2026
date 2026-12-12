import { useEffect, useRef } from "react";
import { headerContent, heroContent } from "@/data/content";
import { Back, CopyMail, cv, email, github, Icon } from "./Tools";
import "./signal.css";

function Wave({ reduced }: { reduced: boolean }) {
  const panel = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = panel.current!;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let animation = 0;
    let previous = -100;
    let phase = 0;
    let pulse = -2000;
    let x = 0, y = 0, targetX = 0, targetY = 0;
    const { sin, cos, PI } = Math;
    const tracks = 360;
    const orbits = Array.from({ length: tracks }, (_, i) => {
      const t = i * 2 * PI / tracks;
      return { t, x: (2 + cos(3 * t)) * cos(2 * t), y: (2 + cos(3 * t)) * sin(2 * t), z: 1.24 * sin(3 * t) };
    });
    function draw(now: number) {
      if (!ctx) return;
      if (!reduced) animation = requestAnimationFrame(draw);
      if (now - previous < 30) return;
      phase += Math.min(60, now - previous) * .00026;
      previous = now;
      const speed = reduced ? 0 : phase;
      const echo = Math.min(1, (now - pulse) / 1600);
      x += (targetX - x) * .08;
      y += (targetY - y) * .08;
      const a = .63 + y + sin(speed) * .18, b = -.37 + x + cos(speed) * .23;
      const ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b);
      const points = orbits.map(p => {
        const u = p.y * ca - p.z * sa, v = p.y * sa + p.z * ca;
        const z = v * cb - p.x * sb;
        const k = 1 / (1 - z * .063);
        return { x: (p.x * cb + v * sb) * k, y: u * k, z, k, t: p.t };
      });
      const size = canvas.width;
      ctx.setTransform(1,0,0,1,0,0);
      ctx.clearRect(0,0,size,size);
      ctx.translate(size / 2, size / 2);
      ctx.scale(size / 8.45, size / 8.45);
      ctx.rotate(-.8 + speed * .37);
      ctx.lineWidth = .013;
      points.map((p, i) => {
        const n = points[(i + 1) % tracks];
        const angle = Math.atan2(n.y - p.y, n.x - p.x);
        const ratio = Math.min(1, Math.abs(n.z - p.z) / Math.hypot(n.x - p.x, n.y - p.y, n.z - p.z));
        return { ...p, angle, ratio };
      }).sort((a,b) => a.z - b.z).forEach(({x, y, z, k, t, ratio, angle}) => {
        const wave = cos(t * 7 - speed * 4);
        const ripple = sin(echo * PI) * sin(t * 9 - echo * 13);
        const r = k * (.68 + .095 * wave + .19 * ripple);
        ctx.beginPath();
        ctx.ellipse(x,y,r * (.12 + .87 * ratio),r,angle,0,2 * PI);
        ctx.fillStyle = "rgba(4,23,17,.15)";
        ctx.fill();
        ctx.strokeStyle = `hsl(${151 + wave * 13 + 36 * ripple} 99% ${54 + z * 10 + wave * 7 + ripple * 8}%)`;
        ctx.stroke();
      });
    }
    const resize = () => {
      canvas.width = canvas.height = Math.min(1500, Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio)));
      if (reduced) { previous = -100; draw(0); }
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const point = (e: PointerEvent) => {
      targetX = .85 * (e.clientX / innerWidth - .5);
      targetY = .85 * (e.clientY / innerHeight - .5);
    };
    const ping = () => { pulse = performance.now(); };
    if (!reduced) {
      window.addEventListener("pointermove", point);
      canvas.addEventListener("pointerdown", ping);
      animation = requestAnimationFrame(draw);
    }
    return () => {
      cancelAnimationFrame(animation);
      observer.disconnect();
      window.removeEventListener("pointermove", point);
      canvas.removeEventListener("pointerdown", ping);
    };
  }, [reduced]);

  return <canvas aria-hidden="true" ref={panel} />;
}

export function Signal({ active, reduced, back }: {active: boolean; reduced: boolean; back: () => void}) {
  return (
    <section className="signal">
      <div className="signal-bar"><span>{heroContent.title}</span><span>{headerContent.availability}</span></div>
      <div className="signal-plot">
        <i/><i/><i/><i/>
        {active && <Wave reduced={reduced} />}
      </div>
      <div className="signal-type">
        <h2><span>Let’s</span><span>talk<em>.</em></span></h2>
        <div><a href={headerContent.contact.href}>{email} <Icon icon="arrow"/></a><CopyMail /></div>
      </div>
      <div className="signal-base">
        <a download href={cv}>Download CV <Icon icon="down"/></a>
        <a href={github} target="_blank" rel="noreferrer">GitHub <Icon icon="arrow"/></a>
        <Back back={back} />
      </div>
    </section>
  );
}
