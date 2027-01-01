import { appearance } from "@/lib/crtAppearance";
import { focusFrame } from "../../desktopFocus";

export type MusicView = {
  image: (src: string) => CanvasImageSource | null;
  hover: string | null;
  focus: string | null;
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
    {
      title: "DetroitBoatClub", artist: "Deergod", cover: artwork("detroit-boat-club"),
      youtube: "https://www.youtube.com/watch?v=EtS0In9N4Y0",
      spotify: "https://open.spotify.com/track/54wBGE2uqM0cSHtOhU1J8L",
      apple: "https://music.apple.com/us/song/detroitboatclub/1556351467",
    },
    {
      title: "NO FUNNY SHIT", artist: "GODHANDUSA", cover: artwork("no-funny-shit"),
      youtube: "https://www.youtube.com/watch?v=8luEj9dkTt0",
      spotify: "https://open.spotify.com/track/21TcbMiTlRcZoy3wo40Cx5",
      apple: "https://music.apple.com/us/song/no-funny-shit/1857772549",
    },
    {
      title: "it's just a few (feat. BONES)", artist: "Cat Soup", cover: artwork("its-just-a-few"),
      youtube: "https://www.youtube.com/watch?v=lX4nIMNBnU4",
      spotify: "https://open.spotify.com/track/1ybHSlo0UdOtSnGCp44g2M",
      apple: "https://music.apple.com/us/song/its-just-a-few-feat-bones/1552638923",
    },
    {
      title: "Everyday", artist: "A$AP Rocky", cover: artwork("everyday"),
      youtube: "https://www.youtube.com/watch?v=UtZBA1bVbcs",
      spotify: "https://open.spotify.com/track/2JIGx5xnbOVpF0a7FPZJFW",
      apple: "https://music.apple.com/us/song/everyday-feat-rod-stewart-x-miguel-x-mark-ronson/994727382",
    },
    {
      title: "HollowPatterns", artist: "Ghost/\\/ghoul", cover: artwork("hollow-patterns"),
      youtube: "https://www.youtube.com/watch?v=WbRh3mJng7U",
      spotify: "https://open.spotify.com/track/3npLCBCZ38aSNpfxrYXpoH",
      apple: "https://music.apple.com/us/song/hollowpatterns/1644986614",
    },
  ],
};

const font = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const charts = {
  artists: { x: 32, width: 300, radius: 36 },
  songs: { x: 374, width: 640, radius: 9 },
};
const rowY = (index: number) => 176 + index * 98;
const providers = [
  { id: "youtube", label: "YouTube" },
  { id: "spotify", label: "Spotify" },
  { id: "apple", label: "Apple Music" },
] as const;
const buttonSize = 74;
const columnX = charts.songs.x + charts.songs.width - buttonSize * providers.length;
export const musicItems = musicPicks.songs.flatMap((track, row) => providers.map(({ id, label }, index) => ({
  id: `song-${row}-${id}`, label: `Open ${track.title} on ${label}`, provider: id, href: track[id],
  x: columnX + index * buttonSize, y: rowY(row) - 44, width: buttonSize, height: 88,
})));

function type(ctx: CanvasRenderingContext2D, size: number, weight: number, color = appearance(ctx).ink) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.letterSpacing = size >= 30 ? "-0.6px" : "0px";
}

function drawProviderIcon(ctx: CanvasRenderingContext2D, id: string, icon: CanvasImageSource | null) {
  if (id === "youtube") {
    ctx.fillStyle = "#f03";
    ctx.beginPath();
    ctx.roundRect(-15, -11, 30, 22, 6);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fill(new Path2D("M-4 -6 L6 0 L-4 6 Z"));
  } else if (id === "spotify") {
    ctx.fillStyle = "#1ed760";
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = appearance(ctx).ink;
    ctx.lineWidth = 2.5;
    ctx.stroke(new Path2D("M-10 -5 Q0 -8 10 -3 M-9 0 Q0 -3 8 2 M-8 5 Q0 3 6 7"));
  } else if (icon) {
    ctx.drawImage(icon, -15, -15, 30, 30);
  }
}

type Chart = keyof typeof charts;
const tabs = [
  { id: "songs", label: "Top 5 Songs", x: 32, y: 18, width: 360, height: 100 },
  { id: "artists", label: "Top 5 Artists", x: 392, y: 18, width: 360, height: 100 },
] as const;
const phoneLinks = musicItems.map((item, index) => ({
  ...item, x: 622 + index % 3 * 126, y: 130 + Math.floor(index / 3) * 124, width: 126, height: 124,
}));

export function phoneMusicItems(chart: Chart) {
  return chart === "songs" ? [...tabs, ...phoneLinks] : tabs;
}

function drawLinks(ctx: CanvasRenderingContext2D, view: MusicView, icon: CanvasImageSource | null, phone = false) {
  for (const { id, provider, x, y, width, height } of phone ? phoneLinks : musicItems) {
    const active = view.hover === id || view.focus === id;
    ctx.save();
    ctx.translate(x + width / 2, y + height / 2);
    ctx.beginPath();
    ctx.arc(0, 0, phone ? 49 : 30, 0, Math.PI * 2);
    ctx.fillStyle = active ? appearance(ctx).selection : appearance(ctx).strip;
    ctx.fill();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const scale = phone ? 2 : active ? 1.3 : 1.12;
    ctx.scale(scale, scale);
    drawProviderIcon(ctx, provider, icon);
    ctx.restore();
  }
}

function row(
  ctx: CanvasRenderingContext2D,
  chart: keyof typeof charts,
  image: CanvasImageSource | null,
  index: number,
) {
  const { x, width, radius } = charts[chart];
  const y = rowY(index);
  const shape = new Path2D();
  shape.roundRect(x, y - 36, 72, 72, radius);
  ctx.save();
  ctx.clip(shape);
  if (image) {
    ctx.drawImage(image, x, y - 36, 72, 72);
  } else {
    ctx.fillStyle = appearance(ctx).sidebar;
    ctx.fill(shape);
  }
  ctx.strokeStyle = appearance(ctx).divider;
  ctx.lineWidth = 2;
  ctx.stroke(shape);
  ctx.restore();

  if (index > 0) {
    ctx.fillStyle = appearance(ctx).line;
    ctx.fillRect(x + 84, y - 49, width - 84, 1);
  }
  type(ctx, 23, 600, appearance(ctx).muted);
  ctx.textAlign = "center";
  ctx.fillText(String(index + 1), x + 92, y + 8);
  ctx.textAlign = "left";
  return { x: x + 112, y, width: width - 112 };
}

function drawChart(ctx: CanvasRenderingContext2D, view: MusicView, chart: Chart) {
  ctx.fillStyle = appearance(ctx).surface;
  ctx.fillRect(0, 0, 1040, 780);
  for (const tab of tabs) {
    ctx.fillStyle = tab.id === chart ? appearance(ctx).selected : appearance(ctx).strip;
    ctx.beginPath();
    ctx.roundRect(tab.x + 6, 26, tab.width - 12, 84, 42);
    ctx.fill();
    type(ctx, 40, 600, tab.id === chart ? appearance(ctx).buttonText : appearance(ctx).ink);
    ctx.textAlign = "center";
    ctx.fillText(tab.label, tab.x + tab.width / 2, 82);
  }
  ctx.textAlign = "left";
  musicPicks[chart].forEach((entry, index) => {
    const y = 192 + index * 124;
    const cover = view.image(entry.cover);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(44, y - 48, 96, 96, chart === "artists" ? 48 : 14);
    ctx.clip();
    if (cover) ctx.drawImage(cover, 44, y - 48, 96, 96);
    ctx.restore();
    type(ctx, 34, 550, appearance(ctx).secondary);
    ctx.fillText(String(index + 1), 162, y + 12);
    type(ctx, 40, 620);
    if ("name" in entry) ctx.fillText(entry.name, 214, y + 14);
    else {
      const [title, guest] = entry.title.split(" (");
      ctx.fillText(title, 214, y - 3, 400);
      type(ctx, 35, 450, appearance(ctx).secondary);
      ctx.fillText(entry.artist + (guest ? " (" + guest : ""), 214, y + 39, 400);
    }
    ctx.fillStyle = appearance(ctx).line;
    if (index < 4) ctx.fillRect(158, y + 61, 836, 2);
  });
  if (chart === "songs") drawLinks(ctx, view, view.image("/media/workstation/music-icon.png"), true);
}

export function drawMusic(ctx: CanvasRenderingContext2D, view: MusicView, chart?: Chart): void {
  if (chart) return drawChart(ctx, view, chart);
  ctx.save();
  ctx.fillStyle = appearance(ctx).surface;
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

  musicPicks.artists.forEach(({ name, cover }, index) => {
    const { x, y, width } = row(ctx, "artists", view.image(cover), index);
    type(ctx, 24, 550);
    ctx.fillText(name, x, y + 8, width);
  });
  musicPicks.songs.forEach(({ title, artist, cover }, index) => {
    const { x, y } = row(ctx, "songs", view.image(cover), index);
    const width = columnX - x - 8;
    type(ctx, 24, 550);
    const split = ctx.measureText(title).width > width ? title.indexOf(" (") : -1;
    if (split > 0) {
      ctx.fillText(title.slice(0, split), x, y - 18, width);
      type(ctx, 22, 500);
      ctx.fillText(title.slice(split + 1), x, y + 7, width);
    } else {
      ctx.fillText(title, x, y - 6, width);
    }
    type(ctx, 22, 450, appearance(ctx).secondary);
    ctx.fillText(artist, x, y + (split > 0 ? 33 : 22), width);
  });
  drawLinks(ctx, view, icon);
  const focused = musicItems.find(item => item.id === view.focus);
  if (focused) focusFrame(ctx, focused.x, focused.y, focused.width, focused.height, 15, 3);
  ctx.restore();
}
