import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { CONFIG } from "@/config/constants";
import { orbitProjects, PROJECT_ORBIT_MEDIA } from "@/data/content";

const { columns, rows, preview, loop } = PROJECT_ORBIT_MEDIA;
const width = 512;
const height = width / CONFIG.projectPreview.ASPECT;
const file = (src: string) => join("public", src);

async function generateOrbit() {
  if (columns * rows !== orbitProjects.length) throw new Error("Every orbit tile needs a project");
  mkdirSync(dirname(file(preview)), { recursive: true });

  const tiles = await Promise.all(orbitProjects.map(async (project, i) => ({
    input: await sharp(file(project.preview)).resize(width, height).png().toBuffer(),
    left: i % columns * width,
    top: Math.floor(i / columns) * height,
  })));
  await sharp({ create: { width: width * columns, height: height * rows, channels: 3, background: "black" } })
    .composite(tiles).webp({ quality: 88, effort: 5 }).toFile(file(preview));

  const filters = orbitProjects.map((_, i) =>
    `[${i}:v]fps=24,scale=${width}:${height}:flags=lanczos,setsar=1,format=yuv420p[v${i}]`);
  const inputs = orbitProjects.map((_, i) => `[v${i}]`).join("");
  filters.push(`${inputs}xstack=grid=${columns}x${rows}[out]`);
  execFileSync("ffmpeg", [
    "-v", "error", "-y", "-filter_complex_threads", "3",
    ...orbitProjects.flatMap(project => ["-threads", "1", "-stream_loop", "-1", "-i", file(project.loop)]),
    "-filter_complex", filters.join(";"), "-map", "[out]", "-an", "-t", "12",
    "-c:v", "libx264", "-threads", "3", "-preset", "slow", "-crf", "22", "-g", "96",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
    "-movflags", "+faststart", file(loop),
  ], { stdio: "inherit" });
}

void generateOrbit();
