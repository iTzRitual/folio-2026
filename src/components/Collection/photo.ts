import { Texture } from "three";

export function photo(url: string, title: string, deferred = false, onSettled?: (loaded: boolean) => void) {
  const img = new Image();
  let original: HTMLImageElement | HTMLCanvasElement = img;
  let disposed = false;
  let started = false;
  let pending = false;
  let bitmap: ImageBitmap | undefined;
  const texture = new Texture<HTMLImageElement | HTMLCanvasElement | ImageBitmap>(img);
  texture.anisotropy = 4;
  img.decoding = "async";
  const loaded = () => { texture.needsUpdate = true; };
  img.onload = () => {
    if (deferred && typeof createImageBitmap === "function") pending = true;
    else loaded();
    onSettled?.(true);
  };
  async function rasterize() {
    try {
      const image = await createImageBitmap(img, {
        imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none",
      });
      if (disposed) return image.close();
      bitmap = image;
      texture.flipY = false;
      texture.image = image;
      loaded();
    } catch {
      if (!disposed) loaded();
    }
  }
  function decode() {
    if (!pending || disposed) return false;
    pending = false;
    void rasterize();
    return true;
  }
  img.onerror = () => {
    if (onSettled) return onSettled(false);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const c = canvas.getContext("2d");
    if (c) {
      c.fillStyle = "#262629";
      c.fillRect(0,0,512,512);
      c.fillStyle = "#fff";
      c.font = "bold 38px sans-serif";
      c.fillText(title, 24, 475, 464);
    }
    original = texture.image = canvas;
    loaded();
  };
  function load() {
    if (disposed || started) return;
    started = true;
    img.src = url;
  }
  if (!deferred) load();
  return { texture, load, decode, image: () => original, ready: () => texture.version > 0, dispose() {
    if (disposed) return;
    disposed = true;
    img.onload = img.onerror = null;
    bitmap?.close();
    texture.dispose();
  } };
}
