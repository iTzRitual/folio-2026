import { focusFrame } from "../../desktopFocus";
import type { AppItem } from "../items";

export type MusicView = {
  image: (src: string) => CanvasImageSource | null;
  hover: string | null;
  focus: string | null;
  selected: number | null;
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
  month: {
    title: "Life Is but a Stream~",
    artist: "$uicideboy$",
    cover: artwork("life-is-but-a-stream"),
    youtube: "https://www.youtube.com/watch?v=mEjtAoJGSvM",
    spotify: "https://open.spotify.com/track/5wRSnumY0x8O47QuxgqwhR",
    apple: "https://music.apple.com/us/song/life-is-but-a-stream/1574359131",
  },
};

const font = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const ink = "#1d1d1f";
const secondary = "#69696f";
const charts = {
  artists: { x: 32, width: 252, radius: 36 },
  songs: { x: 314, width: 324, radius: 9 },
};
const feature = { x: 668, y: 140, width: 340, height: 464 };
const accent = "#cf1644";
const rowY = (index: number) => 176 + index * 98;
const tracks = [...musicPicks.songs, musicPicks.month];
const providers = [
  { id: "youtube", label: "YouTube", x: 418, width: 180 },
  { id: "spotify", label: "Spotify", x: 610, width: 166 },
  { id: "apple", label: "Apple Music", x: 788, width: 220 },
] as const;
const songItems: AppItem[] = tracks.map(({ title, artist }, index) => ({
  id: `song-${index}`, label: `${title} by ${artist}`,
  ...(index === musicPicks.songs.length ? feature : {
    x: charts.songs.x - 8, y: rowY(index) - 44, width: charts.songs.width + 16, height: 88,
  }),
}));

export function musicItems(selected: number | null): readonly AppItem[] {
  const track = selected === null ? null : tracks[selected];
  if (!track) return songItems;
  return [...songItems, ...providers.map(provider => ({
    ...provider, y: 10, height: 48, href: track[provider.id],
    label: `Open ${track.title} on ${provider.label}`,
  }))];
}

function type(ctx: CanvasRenderingContext2D, size: number, weight: number, color = ink) {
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
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.5;
    ctx.stroke(new Path2D("M-10 -5 Q0 -8 10 -3 M-9 0 Q0 -3 8 2 M-8 5 Q0 3 6 7"));
  } else if (icon) {
    ctx.drawImage(icon, -15, -15, 30, 30);
  }
}

function drawHeader(ctx: CanvasRenderingContext2D, view: MusicView, links: readonly AppItem[]) {
  const icon = view.image("/media/workstation/music-icon.png");
  type(ctx, 26, 650);
  const titleX = links.length ? 132 : (1040 - ctx.measureText("Music").width - 44) / 2;
  if (icon) ctx.drawImage(icon, titleX, 17, 34, 34);
  ctx.fillText("Music", titleX + 44, 43);
  if (!links.length) return;

  type(ctx, 22, 550, secondary);
  ctx.fillText("Listen on", 296, 42, 105);
  links.forEach(({ id, x, y, width, height }, index) => {
    const active = view.hover === id || view.focus === id;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 14);
    ctx.fillStyle = active ? "#dedee3" : "#f1f1f4";
    ctx.fill();
    ctx.translate(x + 29, y + height / 2);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    drawProviderIcon(ctx, id, icon);
    type(ctx, 22, 600);
    ctx.fillText(providers[index].label, 23, 8, width - 90);
    ctx.translate(width - 52, 0);
    ctx.strokeStyle = active ? ink : secondary;
    ctx.lineWidth = 2.5;
    ctx.stroke(new Path2D("M-6 6 L6 -6 M-5 -6 H6 V5"));
    ctx.restore();
  });
}

function drawToggle(ctx: CanvasRenderingContext2D, x: number, y: number, active: boolean, selected: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = active || selected ? accent : "#fff";
  ctx.strokeStyle = "#ffffffcc";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (selected) {
    ctx.lineCap = "round";
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = "#fff";
    ctx.stroke(new Path2D("M-4 -4 L4 4 M4 -4 L-4 4"));
  } else {
    ctx.fillStyle = active ? "#fff" : accent;
    for (const offset of [-6, 0, 6]) {
      ctx.beginPath();
      ctx.arc(offset, 0, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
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
  const { x, y, width, height } = feature;
  const index = musicPicks.songs.length;
  const id = songItems[index].id;
  const active = view.hover === id || view.focus === id;
  const selected = view.selected === index;
  const panel = new Path2D();
  panel.roundRect(x, y, width, height, 17);
  ctx.save();
  ctx.shadowColor = "rgba(57, 21, 17, 0.18)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = "#efe9e6";
  ctx.fill(panel);
  ctx.restore();
  ctx.save();
  ctx.clip(panel);
  if (image) ctx.drawImage(image, x, y, width, width);
  const color = ctx.createLinearGradient(x, 480, x + 70, 648);
  color.addColorStop(0, "#be3829");
  color.addColorStop(1, "#591316");
  ctx.fillStyle = color;
  ctx.fillRect(x, 480, width, 124);
  type(ctx, 31, 700, "#fff");
  ctx.fillText(pick.title, x + 20, 535, width - 40);
  type(ctx, 25, 500, "#f7e3df");
  ctx.fillText(pick.artist, x + 20, 571, width - 80);
  ctx.restore();
  if (active || selected) {
    ctx.lineWidth = 5;
    ctx.strokeStyle = selected ? accent : "#ff8099";
    ctx.stroke(panel);
  }
  drawToggle(ctx, x + width - 34, 564, active, selected);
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

  const items = musicItems(view.selected);
  drawHeader(ctx, view, items.slice(songItems.length));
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
    const item = songItems[index];
    const selected = view.selected === index;
    const active = view.hover === item.id || view.focus === item.id;
    if (selected || active) {
      ctx.beginPath();
      ctx.roundRect(item.x, item.y, item.width, item.height, 15);
      ctx.fillStyle = selected ? "#ffe3ea" : "#f2f2f5";
      ctx.fill();
    }
    const { x, y, width } = row(ctx, "songs", view.image(cover), index);
    drawToggle(ctx, charts.songs.x + 62, y + 26, active, selected);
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
  const focused = items.find(item => item.id === view.focus);
  if (focused) focusFrame(ctx, focused.x, focused.y, focused.width, focused.height, 15, 3);
  ctx.restore();
}
