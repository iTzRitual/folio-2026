const light = {
  ink: "#1d1d1f", secondary: "#616168", muted: "#45454b", accent: "#0071df", red: "#c42922",
  surface: "#fff", paper: "#efeeee", sidebar: "#eeeef0", elevated: "#fff", strip: "#f5f5f7",
  line: "#dedee1", divider: "#0002", hover: "#0001", selection: "#d5d5d9", focus: "#e6f1ff",
  selected: "#1d1d1f", buttonText: "#fff", chrome: "#fafafa", chromeEnd: "#dedfe2",
};

const dark = {
  ink: "#f5f5f7", secondary: "#c1c1c8", muted: "#c9c9d0", accent: "#69b5ff", red: "#ff7870",
  surface: "#1c1c1e", paper: "#202023", sidebar: "#28282b", elevated: "#38383d", strip: "#262629",
  line: "#404045", divider: "#fff2", hover: "#fff1", selection: "#505057", focus: "#18416a",
  selected: "#f4f4f6", buttonText: "#171719", chrome: "#37373b", chromeEnd: "#29292c",
};

const darkCanvases = new WeakSet<CanvasRenderingContext2D>();

export function setAppearance(ctx: CanvasRenderingContext2D, isDark: boolean) {
  if (darkCanvases.has(ctx) === isDark) return false;
  if (isDark) darkCanvases.add(ctx);
  else darkCanvases.delete(ctx);
  return true;
}

export function appearance(ctx: CanvasRenderingContext2D) {
  return darkCanvases.has(ctx) ? dark : light;
}
