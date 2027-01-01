export type MusicView = {
  image: (src: string) => CanvasImageSource | null;
};

const artwork = (name: string) => `/media/workstation/music-picks/${name}.webp`;

export const musicPicks = {
  artists: [
    { name: "BONES", cover: artwork("bones") },
    { name: "The Prodigy", cover: artwork("the-prodigy") },
    { name: "IVOXYGEN", cover: artwork("ivoxygen") },
    { name: "PRO8L3M", cover: artwork("pro8l3m") },
    { name: "A$AP Rocky", cover: artwork("asap-rocky") },
  ],
  songs: [
    { title: "DetroitBoatClub", artist: "Deergod", cover: artwork("detroit-boat-club") },
    { title: "NO FUNNY SHIT", artist: "GODHANDUSA", cover: artwork("no-funny-shit") },
    { title: "it's just a few (feat. BONES)", artist: "Cat Soup", cover: artwork("its-just-a-few") },
    { title: "Everyday", artist: "A$AP Rocky", cover: artwork("everyday") },
    { title: "HollowPatterns", artist: "Ghost/\\/ghoul", cover: artwork("hollow-patterns") },
  ],
  month: {
    title: "Life Is but a Stream~",
    artist: "$uicideboy$",
    cover: artwork("life-is-but-a-stream"),
  },
};

const font = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const ink = "#1d1d1f";
const secondary = "#69696f";
const charts = {
  artists: { x: 32, width: 252, radius: 36 },
  songs: { x: 314, width: 324, radius: 9 },
};
const feature = { x: 668, width: 340 };

function type(ctx: CanvasRenderingContext2D, size: number, weight: number, color = ink) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.letterSpacing = size >= 30 ? "-0.6px" : "0px";
}

function row(
  ctx: CanvasRenderingContext2D,
  chart: keyof typeof charts,
  image: CanvasImageSource | null,
  index: number,
) {
  const { x, width, radius } = charts[chart];
  const y = 176 + index * 98;
  const shape = new Path2D();
  shape.roundRect(x, y - 36, 72, 72, radius);
  ctx.save();
  ctx.clip(shape);
  if (image) {
    ctx.drawImage(image, x, y - 36, 72, 72);
  } else {
    ctx.fillStyle = "#efeff1";
    ctx.fill(shape);
  }
  ctx.strokeStyle = "rgba(0,0,0,0.12)";
  ctx.lineWidth = 2;
  ctx.stroke(shape);
  ctx.restore();

  if (index > 0) {
    ctx.fillStyle = "#e3e3e6";
    ctx.fillRect(x + 84, y - 49, width - 84, 1);
  }
  type(ctx, 23, 600, "#545458");
  ctx.textAlign = "center";
  ctx.fillText(String(index + 1), x + 92, y + 8);
  ctx.textAlign = "left";
  return { x: x + 112, y, width: width - 112 };
}

function drawMonth(ctx: CanvasRenderingContext2D, view: MusicView) {
  const pick = musicPicks.month;
  const image = view.image(pick.cover);
  const { x, width } = feature;
  const panel = new Path2D();
  panel.roundRect(x, 140, width, 464, 17);
  ctx.save();
  ctx.shadowColor = "rgba(57, 21, 17, 0.18)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = "#efe9e6";
  ctx.fill(panel);
  ctx.restore();
  ctx.save();
  ctx.clip(panel);
  if (image) ctx.drawImage(image, x, 140, width, width);
  const color = ctx.createLinearGradient(x, 480, x + 70, 648);
  color.addColorStop(0, "#be3829");
  color.addColorStop(1, "#591316");
  ctx.fillStyle = color;
  ctx.fillRect(x, 480, width, 124);
  type(ctx, 31, 700, "#fff");
  ctx.fillText(pick.title, x + 20, 535, width - 40);
  type(ctx, 25, 500, "#f7e3df");
  ctx.fillText(pick.artist, x + 20, 571, width - 40);
  ctx.restore();
}

export function drawMusic(ctx: CanvasRenderingContext2D, view: MusicView): void {
  ctx.save();
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 1040, 644);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.direction = "ltr";
  ctx.fontKerning = "normal";
  ctx.wordSpacing = "0px";
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const icon = view.image("/media/workstation/music-icon.png");
  type(ctx, 26, 650);
  const titleX = (1040 - ctx.measureText("Music").width - 44) / 2;
  if (icon) ctx.drawImage(icon, titleX, 17, 34, 34);
  ctx.fillText("Music", titleX + 44, 43);
  type(ctx, 31, 700);
  ctx.fillText("Top 5 Artists", charts.artists.x, 108);
  ctx.fillText("Top 5 Songs", charts.songs.x, 108);
  ctx.fillText("My Song of the Month", feature.x, 108, feature.width);

  musicPicks.artists.forEach(({ name, cover }, index) => {
    const { x, y, width } = row(ctx, "artists", view.image(cover), index);
    type(ctx, 24, 550);
    ctx.fillText(name, x, y + 8, width);
  });
  musicPicks.songs.forEach(({ title, artist, cover }, index) => {
    const { x, y, width } = row(ctx, "songs", view.image(cover), index);
    type(ctx, 24, 550);
    const split = ctx.measureText(title).width > width ? title.indexOf(" (") : -1;
    if (split > 0) {
      ctx.fillText(title.slice(0, split), x, y - 18, width);
      type(ctx, 22, 500);
      ctx.fillText(title.slice(split + 1), x, y + 7, width);
    } else {
      ctx.fillText(title, x, y - 6, width);
    }
    type(ctx, 22, 450, secondary);
    ctx.fillText(artist, x, y + (split > 0 ? 33 : 22), width);
  });
  drawMonth(ctx, view);
  ctx.restore();
}
