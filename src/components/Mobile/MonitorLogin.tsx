import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { CanvasTexture, LinearFilter, MathUtils, Mesh, MeshBasicMaterial, SRGBColorSpace, type BufferGeometry } from "three";
import { bioImage, heroContent } from "@/data/content";
import { CONFIG } from "@/config/constants";

const dateFormat = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" });
const timeFormat = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

function createLogin() {
  const canvas = document.createElement("canvas");
  const w = canvas.width = CONFIG.mobile.DESK.LOGIN_WIDTH;
  const h = canvas.height = w / CONFIG.workstation.PLANE_ASPECT;
  const ctx = canvas.getContext("2d")!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  const avatar = new Image();
  let minute = -1;
  const draw = () => {
    const now = new Date();
    minute = Math.floor(now.getTime() / 60000);
    ctx.clearRect(0, 0, w, h);
    const tint = ctx.createLinearGradient(0, 0, 0, h);
    tint.addColorStop(0, "rgba(4,17,37,.48)");
    tint.addColorStop(.47, "rgba(7,19,37,.18)");
    tint.addColorStop(.83, "rgba(14,12,22,.55)");
    tint.addColorStop(1, "rgba(10,9,17,.66)");
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,.4)";
    ctx.shadowBlur = w * .024;
    ctx.shadowOffsetY = w * .005;
    const label = (text: string, y: number, size: number, weight: number) => {
      ctx.font = `${weight} ${w * size}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`;
      ctx.fillText(text, w / 2, h * y);
    };
    label(dateFormat.format(now), .116, .043, 500);
    label(timeFormat.format(now), .26, .161, 600);
    ctx.save();
    const crop = CONFIG.mobile.DESK.AVATAR;
    const r = w * crop.radius;
    const cy = h * crop.centerY;
    ctx.beginPath();
    ctx.arc(w / 2, cy, r, 0, 2 * Math.PI);
    ctx.fillStyle = "#263646";
    ctx.fill();
    ctx.clip();
    ctx.shadowColor = "transparent";
    if (avatar.naturalWidth) {
      ctx.drawImage(avatar, crop.x, crop.y, crop.size, crop.size, w / 2 - r, cy - r, r * 2, r * 2);
    } else {
      ctx.fillStyle = "#fff";
      label("NM", crop.centerY, .032, 600);
    }
    ctx.lineWidth = w * .005;
    ctx.strokeStyle = "rgba(255,255,255,.55)";
    ctx.stroke();
    ctx.restore();
    label(heroContent.title, .798, .045, 600);
    ctx.beginPath();
    ctx.roundRect(w * .345, h * .852, w * .31, h * .088, h * .044);
    ctx.fillStyle = "rgba(255,255,255,.24)";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,.2)";
    ctx.stroke();
    ctx.fillStyle = "#fff";
    label("Tap to log in", .897, .036, 500);
    ctx.restore();
    texture.needsUpdate = true;
  };
  return {
    texture,
    load() {
      avatar.onload = draw;
      avatar.src = bioImage.src;
      draw();
    },
    update() {
      if (Math.floor(Date.now() / 60000) !== minute) draw();
    },
    dispose() {
      avatar.onload = null;
      texture.dispose();
    },
  };
}

export function MonitorLogin({ geometry, framing }: {
  geometry: BufferGeometry;
  framing: RefObject<{ zoom: number }>;
}) {
  const login = useMemo(() => createLogin(), []);
  const layer = useRef<Mesh<BufferGeometry, MeshBasicMaterial>>(null);
  useEffect(() => {
    login.load();
    return () => login.dispose();
  }, [login]);
  useFrame(() => {
    const mesh = layer.current;
    if (!mesh) return;
    const progress = MathUtils.smoothstep(framing.current.zoom, .28, .71);
    mesh.visible = progress < 1;
    if (!mesh.visible) return;
    login.update();
    mesh.scale.setScalar(1 + .058 * progress);
    mesh.material.opacity = 1 - progress;
  }, .6);

  return (
    <mesh ref={layer} geometry={geometry} renderOrder={16} frustumCulled={false} raycast={() => null}>
      <meshBasicMaterial map={login.texture} transparent depthTest={false} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
