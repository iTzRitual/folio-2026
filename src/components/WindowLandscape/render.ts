import sharp from "sharp";
import { forest } from "./forest";
import { paint, pixel, water } from "./lakeside";
import { canopy, cell, eye, ground, reach, trunk } from "./landforms";
import { terrain } from "./peaks";
import { sky } from "./sky";
import { moonLake, moonSky, moonTerrain } from "./moonlight";
import { panorama } from "./view";

const resolution = 960;
const width = Math.round(panorama.arc * resolution);
const height = Math.round(panorama.span * resolution);
const horizon = Math.round(panorama.top * resolution);
const pixels = Buffer.alloc(width * height * 3);
const moon = Buffer.alloc(pixels.length);
const lake = Buffer.alloc(width * height);
const reflection = new Uint32Array(height);
const view = new Uint32Array(height);
const mirror = new Uint32Array(height);

function column(theta: number) {
  view.fill(0);
  mirror.fill(0);
  const dx = Math.sin(theta), dz = Math.cos(theta);
  const step = Math.sign(dx);
  const sx = Math.abs(1 / dx), sz = 1 / dz;
  let near = 76;
  let x = Math.floor(dx * near), z = Math.floor(dz * near);
  let edgeX = (x + Number(step > 0)) / dx, edgeZ = (z + 1) / dz;
  let side = false;
  let bottom = 1 - height + horizon, reflection = 0;
  while (near < reach) {
    const far = Math.min(edgeX, edgeZ);
    const key = cell(x, z);
    const land = ground[key];
    const tree = canopy[key];
    const high = Math.max(land, tree);
    if (high > 0) {
      const wallU = (side ? dz : dx) * near;
      const directTop = Math.ceil((high - eye) * resolution / (high < eye ? far : near));
      const reflectedTop = Math.ceil((high + eye) * resolution / near);
      const base = Math.ceil(-eye * resolution / near);
      const waterline = Math.ceil(eye * resolution / near);
      if (directTop > bottom || reflectedTop > reflection) {
        const [wall, roof] = paint(key, x, z, theta, near, tree > land, side);
        const soil = tree > land ? paint(key, x, z, theta, near, false, side) : null;
        const floor = Math.max(land, tree - (trunk[key] ? trunk[key] : 7));
        const surface = (y: number, reflected: boolean) => {
          const slope = y / resolution;
          const eyeY = reflected ? -eye : eye;
          const h = near * slope + eyeY;
          if (soil && h < floor) {
            if (h < land || trunk[key]) return pixel(soil[0], wallU, h, false, true);
            if (far * slope + eyeY >= land) return 0;
            const distance = (land - eyeY) / slope;
            return pixel(soil[1], dx * distance, dz * distance, false, false);
          }
          if (h > high) {
            const distance = (high - eyeY) / slope;
            return pixel(roof, dx * distance, dz * distance, tree > land, false);
          }
          return pixel(wall, wallU, h, tree > land, true);
        };
        for (let y = Math.max(base, bottom); y < directTop; y++) {
          const row = horizon - y;
          if (!view[row]) view[row] = surface(y, false);
        }
        for (let y = Math.max(waterline, reflection); y < Math.min(height, reflectedTop); y++) {
          if (!mirror[y]) mirror[y] = surface(y, true);
        }
        while (bottom <= horizon && view[horizon - bottom]) bottom++;
        reflection = waterline;
        while (reflection < height && mirror[reflection]) reflection++;
      }
    }
    near = far;
    side = edgeX < edgeZ;
    if (side) {
      edgeX += sx;
      x += step;
    } else {
      edgeZ += sz;
      z++;
    }
  }
}

function render() {
  terrain();
  const trees = forest();
  for (let i = 0; i < width; i++) {
    const theta = panorama.left + (i + .5) / resolution;
    column(theta);
    for (let row = 0; row < height; row++) {
      const y = (horizon - row) / resolution;
      reflection[row] = mirror[row] ? moonTerrain(mirror[row], theta, row / resolution) : moonSky(theta, row / resolution);
      if (!mirror[row]) mirror[row] = sky(theta, row / resolution);
      if (!view[row] && y >= 0) {
        view[row] = sky(theta, y);
        moon.writeUIntBE(moonSky(theta, y), (row * width + i) * 3, 3);
      } else if (view[row]) {
        moon.writeUIntBE(moonTerrain(view[row], theta, y), (row * width + i) * 3, 3);
      }
    }
    for (let row = 0; row < height; row++) {
      const color = view[row] || water(theta, (row - horizon) / resolution, mirror, resolution);
      const pos = (row * width + i) * 3;
      if (!view[row]) {
        lake[row * width + i] = 255;
        moon.writeUIntBE(moonLake(theta, (row - horizon) / resolution, reflection, resolution), pos, 3);
      }
      pixels[pos] = color >> 16;
      pixels[pos + 1] = color >> 8;
      pixels[pos + 2] = color;
    }
  }
  console.log({ trees, width, height });
  const write = (data: Buffer, name: string, quality: number) =>
    sharp(data, { raw: { width, height, channels: 3 } }).webp({ quality, effort: 5 })
      .toFile(`src/components/WindowLandscape/${name}.webp`);
  return Promise.all([
    write(pixels, "valley", 83),
    write(moon, "moonlit", 88),
    sharp(lake, { raw: { width, height, channels: 1 } }).resize(width / 3).greyscale()
      .png({ palette: true, colours: 8 }).toFile("src/components/WindowLandscape/lake.png"),
  ]);
}

render().then(console.log);
