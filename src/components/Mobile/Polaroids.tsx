import { useEffect, useMemo } from "react";
import { CanvasTexture, MathUtils, SRGBColorSpace } from "three";
import { CONFIG } from "@/config/constants";
import { bioImage, projectsData } from "@/data/content";
import { WORKSTATION_WALLPAPER_SRC } from "@/lib/virtualDesktop";

const desk = CONFIG.mobile.DESK;
const city = CONFIG.workstation.WINDOW_VIEW.url;
const photos = {
  beach: { src: bioImage.src, x: .52, y: .48, zoom: 1.2 },
  field: { src: WORKSTATION_WALLPAPER_SRC, x: .63, y: .54, zoom: 1.3 },
  skyline: { src: city, x: .32, y: .39, zoom: 1.35 },
  city: { src: city, x: .8, y: .69, zoom: 2 },
  record: { src: CONFIG.workstation.RECORD_COVER_URL, x: .5, y: .5, zoom: 1 },
  controller: { src: projectsData.find(project => project.slug === "controller-configurator")?.preview ?? city, x: .65, y: .56, zoom: 1.43 },
};
const ignore = () => null;

type Photo = typeof desk.POLAROIDS[number] | typeof CONFIG.workstation.WALL_PRINTS[number];

export function Print({ photo, index, tablet = 0 }: { photo: Photo; index: number; tablet?: number }) {
  const texture = useMemo(() => {
    const paper = document.createElement("canvas");
    paper.width = paper.height = 192;
    const texture = new CanvasTexture(paper);
    texture.colorSpace = SRGBColorSpace;
    return texture;
  }, []);
  useEffect(() => {
    const { src, x, y, zoom } = photos[photo.photo];
    const ctx = texture.image.getContext("2d")!;
    const image = new Image();
    image.onload = () => {
      const side = Math.min(image.naturalWidth, image.naturalHeight) / zoom;
      const left = Math.max(0, Math.min(image.naturalWidth - side, image.naturalWidth * x - side / 2));
      const top = Math.max(0, Math.min(image.naturalHeight - side, image.naturalHeight * y - side / 2));
      ctx.clearRect(0, 0, 192, 192);
      ctx.save();
      ctx.shadowColor = "rgba(12,9,6,.56)";
      ctx.shadowBlur = 7;
      ctx.shadowOffsetX = 3;
      ctx.shadowOffsetY = 5;
      ctx.fillStyle = "#eee7d8";
      ctx.fillRect(26, 17, 140, 157);
      ctx.restore();
      ctx.drawImage(image, left, top, side, side, 36, 27, 120, 120);
      ctx.fillStyle = "rgba(70,50,37,.11)";
      ctx.fillRect(36, 27, 120, 120);
      ctx.save();
      ctx.translate(95, 17);
      ctx.rotate(photo.tilt * 1.4);
      ctx.fillStyle = "rgba(209,188,144,.74)";
      ctx.fillRect(-28, -10, 56, 20);
      ctx.restore();
      texture.needsUpdate = true;
    };
    image.src = src;
    return () => {
      image.onload = null;
      texture.dispose();
    };
  }, [photo, texture]);
  const y = "tabletY" in photo ? MathUtils.lerp(photo.y, photo.tabletY, tablet) : photo.y;
  const span = desk.PRINT_WIDTH * 192 / 140;
  return (
    <mesh position={[photo.x, y, index * .0005]} rotation={[0, 0, photo.tilt]} raycast={ignore} renderOrder={index}>
      <planeGeometry args={[span, span]} />
      <meshStandardMaterial map={texture} transparent depthWrite={false} roughness={.95} envMapIntensity={.14} />
    </mesh>
  );
}

export function Polaroids({ supportY, tablet }: { supportY: number; tablet: number }) {
  return (
    <group name="TapedPolaroids" position={[0, supportY, desk.PRINT_Z]}>
      {desk.POLAROIDS.map((photo, index) => <Print key={photo.photo} photo={photo} index={index} tablet={tablet} />)}
    </group>
  );
}
