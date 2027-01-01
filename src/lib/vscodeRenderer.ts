import * as THREE from "three";
import { CONFIG } from "@/config/constants";
import { focusFrame, focusWindowControl, windowControls, type EditorTarget } from "./desktopFocus";
import type { SourceFile, SourceManifest } from "@/lib/sourceManifest";

export type VSCodeScrollbarKind = "tree-y" | "editor-y" | "editor-x";

export type VSCodeScrollbarDrag = {
  kind: VSCodeScrollbarKind;
  grabOffset: number;
};

export type EditorWindowLayout = {
  compact?: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  chromeHeight: number;
};

type TreeNode = {
  name: string;
  path: string;
  type: "folder" | "file";
  children: TreeNode[];
  file: SourceFile | null;
};

type TreeRow = {
  node: TreeNode;
  depth: number;
};

type EditorMetrics = {
  contentTop: number;
  contentBottom: number;
  sidebarX: number;
  sidebarWidth: number;
  panelHeaderHeight: number;
  treeTop: number;
  treeBottom: number;
  treePadding: number;
  treeFontSize: number;
  treeRowHeight: number;
  editorX: number;
  editorWidth: number;
  tabHeight: number;
  breadcrumbHeight: number;
  codeTop: number;
  codeBottom: number;
  codeFontSize: number;
  codeLineHeight: number;
  lineNumberWidth: number;
  codePadding: number;
};

export type VSCodeRenderer = {
  dark?: boolean;
  focus?: EditorTarget;
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  layout: EditorWindowLayout;
  controlsScale: number;
  root: TreeNode;
  expanded: Set<string>;
  rows: TreeRow[];
  selectedPath: string | null;
  showFiles: boolean;
  hoveredPath: string | null;
  treeScroll: number;
  editorScrollY: number;
  editorScrollX: number;
  hoveredScrollbar: VSCodeScrollbarKind | null;
  activeScrollbar: VSCodeScrollbarKind | null;
  sourceVersion: string | null;
  loadState: "loading" | "ready" | "error";
};

export type VSCodeSessionSnapshot = {
  expanded: string[];
  selectedPath: string | null;
  treeScroll: number;
  editorScrollY: number;
  editorScrollX: number;
  loadState: "loading" | "ready" | "error";
};

type ScrollbarGeometry = {
  kind: VSCodeScrollbarKind;
  orientation: "horizontal" | "vertical";
  crossPosition: number;
  trackStart: number;
  trackLength: number;
  thumbStart: number;
  thumbLength: number;
  maxScroll: number;
};

const keywordPattern = /^(?:as|async|await|break|case|catch|class|const|continue|default|delete|do|else|export|extends|false|finally|for|from|function|if|implements|import|in|instanceof|interface|let|new|null|of|private|protected|public|return|static|super|switch|throw|true|try|type|typeof|undefined|var|void|while|with|yield)$/;
const typePattern = /^(?:Array|Record|Promise|ReactNode|string|number|boolean|unknown|never|void|HTMLElement|HTMLCanvasElement|CanvasRenderingContext2D)$/;
const tokenPattern = /(\/\/.*$|\/\*.*?\*\/|<!--.*?-->|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b[A-Za-z_$][\w$]*\b|\b\d+(?:\.\d+)?\b)/g;
function createRoot(): TreeNode {
  return {
    name: "folio-2026",
    path: "",
    type: "folder",
    children: [],
    file: null,
  };
}

function sortTree(node: TreeNode) {
  node.children.sort((a, b) => {
    if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  node.children.forEach(sortTree);
}

function buildTree(files: SourceFile[]) {
  const root = createRoot();

  for (const file of files) {
    const parts = file.path.split("/");
    let current = root;

    for (let index = 0; index < parts.length; index += 1) {
      const name = parts[index];
      const nodePath = parts.slice(0, index + 1).join("/");
      const isFile = index === parts.length - 1;
      let child = current.children.find((node) => node.name === name);

      if (!child) {
        child = {
          name,
          path: nodePath,
          type: isFile ? "file" : "folder",
          children: [],
          file: isFile ? file : null,
        };
        current.children.push(child);
      }

      current = child;
    }
  }

  sortTree(root);
  return root;
}

function flattenTree(root: TreeNode, expanded: Set<string>) {
  const rows: TreeRow[] = [];

  const visit = (node: TreeNode, depth: number) => {
    rows.push({ node, depth });

    if (node.type === "folder" && expanded.has(node.path)) {
      node.children.forEach((child) => visit(child, depth + 1));
    }
  };

  root.children.forEach((child) => visit(child, 0));
  return rows;
}

function findFile(root: TreeNode, path: string): TreeNode | null {
  for (const child of root.children) {
    if (child.path === path) return child;
    const match = findFile(child, path);
    if (match) return match;
  }

  return null;
}

function getMetrics(renderer: VSCodeRenderer): EditorMetrics {
  const { layout } = renderer;
  const contentTop = layout.y + layout.chromeHeight;
  const contentBottom = layout.y + layout.height;
  if (layout.compact) {
    const font = layout.width * CONFIG.mobile.DESK.EDITOR_FONT;
    return {
      contentTop, contentBottom,
      sidebarX: layout.x, sidebarWidth: layout.width,
      panelHeaderHeight: 0,
      treeTop: contentTop, treeBottom: contentBottom,
      treePadding: font, treeFontSize: font * 1.15, treeRowHeight: font * 3.1,
      editorX: layout.x, editorWidth: layout.width,
      tabHeight: 0, breadcrumbHeight: 0,
      codeTop: contentTop + font * .35, codeBottom: contentBottom - font * .4,
      codeFontSize: font, codeLineHeight: font * 1.55,
      lineNumberWidth: font * 2.45, codePadding: font * .65,
    };
  }
  const sidebarWidth = THREE.MathUtils.clamp(
    layout.width * 0.29,
    layout.chromeHeight * 6.8,
    layout.width * 0.36,
  );
  const panelHeaderHeight = layout.chromeHeight * 1.28;
  const treeFontSize = Math.max(12, layout.chromeHeight * CONFIG.workstation.TV_FOCUS.TREE_FONT);
  const treeRowHeight = Math.max(treeFontSize * 1.72, layout.chromeHeight * 0.46);
  const editorX = layout.x + sidebarWidth;
  const tabHeight = layout.chromeHeight * 0.76;
  const breadcrumbHeight = layout.chromeHeight * 0.58;
  const codeFontSize = Math.max(11, layout.chromeHeight * CONFIG.workstation.TV_FOCUS.CODE_FONT);
  const codeLineHeight = codeFontSize * 1.55;

  return {
    contentTop,
    contentBottom,
    sidebarX: layout.x,
    sidebarWidth,
    panelHeaderHeight,
    treeTop: contentTop + panelHeaderHeight,
    treeBottom: contentBottom,
    treePadding: layout.chromeHeight * 0.28,
    treeFontSize,
    treeRowHeight,
    editorX,
    editorWidth: layout.width - sidebarWidth,
    tabHeight,
    breadcrumbHeight,
    codeTop: contentTop + tabHeight + breadcrumbHeight,
    codeBottom: contentBottom,
    codeFontSize,
    codeLineHeight,
    lineNumberWidth: layout.chromeHeight * 1.2,
    codePadding: layout.chromeHeight * 0.32,
  };
}

function markTexture(renderer: VSCodeRenderer) {
  renderer.texture.needsUpdate = true;
}

function fitText(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
) {
  if (context.measureText(text).width <= maxWidth) return text;

  let low = 0;
  let high = text.length;

  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const candidate = `${text.slice(0, middle)}…`;

    if (context.measureText(candidate).width <= maxWidth) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }

  return `${text.slice(0, low)}…`;
}

const lightTokens: Record<string, string> = {
  "#161616": "#eeeeef", "#181818": "#f3f3f3", "#1e1e1e": "#ffffff", "#252526": "#f7f7f7",
  "#2a2a2a": "#cccccc", "#2a2d2e": "#e8e8e8", "#2b2b2b": "#dddddd", "#303030": "#d8d8d8",
  "#37373d": "#cce8ff", "#4ec9b0": "#267f99", "#519aba": "#1364a0", "#65bfff": "#005aa1",
  "#6a9955": "#008000", "#75beff": "#0359ad", "#858585": "#6b6b6b", "#9d9d9d": "#555555",
  "#9da2a6": "#484848", "#a5a5a5": "#4c4c4c", "#a6a6a6": "#444444", "#a7a7a7": "#505050",
  "#b5cea8": "#098658", "#bbbbbb": "#555555", "#c4c4c4": "#454545", "#c586c0": "#af00db",
  "#cccccc": "#333333", "#ce9178": "#a31515", "#d4d4d4": "#171717", "#d7ba7d": "#975500",
  "#d7d7d7": "#333333", "#dcdcaa": "#795e26", "#ddd": "#333333", "#e8d44d": "#8f6700",
  "#efefef": "#151515", "#ffffff": "#111111",
};

const lightEditors = new WeakSet<CanvasRenderingContext2D>();

function editorColor(context: CanvasRenderingContext2D, color: string) {
  return lightEditors.has(context) ? lightTokens[color] ?? color : color;
}

function fileColor(name: string) {
  const extension = name.split(".").pop()?.toLowerCase();

  if (extension === "tsx") return "#4ec9b0";
  if (extension === "ts") return "#519aba";
  if (extension === "css") return "#c586c0";
  if (extension === "json") return "#dcdcaa";
  if (extension === "md") return "#75beff";
  if (extension === "svg") return "#d7ba7d";
  if (extension === "mjs" || extension === "js") return "#e8d44d";
  return "#9da2a6";
}

function drawTrafficLights(renderer: VSCodeRenderer) {
  const { context, layout, controlsScale } = renderer;
  const { x, y, radius, pitch } = windowControls(layout, controlsScale);

  CONFIG.workstation.BROWSER_LIGHTS.forEach((color, index) => {
    context.fillStyle = color;
    context.beginPath();
    context.arc(
      x + index * pitch,
      y,
      radius,
      0,
      Math.PI * 2,
    );
    context.fill();
  });
  if (renderer.focus === "close" || renderer.focus === "minimize") {
    focusWindowControl(context, x + (renderer.focus === "close" ? 0 : pitch), y, radius);
  }
}

function drawChrome(renderer: VSCodeRenderer) {
  const { context, layout } = renderer;
  context.fillStyle = editorColor(context, "#181818");
  context.fillRect(layout.x, layout.y, layout.width, layout.chromeHeight);
  context.fillStyle = editorColor(context, "#2a2a2a");
  context.fillRect(
    layout.x,
    layout.y + layout.chromeHeight - Math.max(1, layout.chromeHeight * 0.018),
    layout.width,
    Math.max(1, layout.chromeHeight * 0.018),
  );
  drawTrafficLights(renderer);

  const fontSize = layout.chromeHeight * 0.27;
  context.font = `500 ${fontSize}px Arial`;
  context.fillStyle = editorColor(context, "#a6a6a6");
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(
    "folio-2026 — Visual Studio Code",
    layout.x + layout.width / 2,
    layout.y + layout.chromeHeight / 2,
  );
}

function drawChevron(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  expanded: boolean,
) {
  context.strokeStyle = editorColor(context, "#a7a7a7");
  context.lineWidth = Math.max(1, size * 0.14);
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();

  if (expanded) {
    context.moveTo(x - size * 0.38, y - size * 0.18);
    context.lineTo(x, y + size * 0.2);
    context.lineTo(x + size * 0.38, y - size * 0.18);
  } else {
    context.moveTo(x - size * 0.18, y - size * 0.38);
    context.lineTo(x + size * 0.2, y);
    context.lineTo(x - size * 0.18, y + size * 0.38);
  }

  context.stroke();
}

function drawFolder(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
) {
  context.strokeStyle = editorColor(context, "#c4c4c4");
  context.lineWidth = Math.max(1, size * 0.09);
  context.beginPath();
  context.roundRect(x, y - size * 0.32, size * 0.9, size * 0.64, size * 0.1);
  context.stroke();
}

function drawFileBadge(
  context: CanvasRenderingContext2D,
  node: TreeNode,
  x: number,
  y: number,
  size: number,
) {
  const extension = node.name.includes(".")
    ? node.name.split(".").pop()?.slice(0, 2).toUpperCase()
    : "•";
  context.fillStyle = editorColor(context, fileColor(node.name));
  context.font = `700 ${size * 0.58}px Arial`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(extension ?? "•", x + size * 0.42, y);
}

function createScrollbarGeometry(
  renderer: VSCodeRenderer,
  kind: VSCodeScrollbarKind,
  orientation: ScrollbarGeometry["orientation"],
  crossPosition: number,
  trackStart: number,
  trackLength: number,
  visibleAmount: number,
  totalAmount: number,
  scroll: number,
) {
  if (totalAmount <= visibleAmount || totalAmount <= 0) return null;

  const thumbLength = Math.max(
    trackLength * (visibleAmount / totalAmount),
    renderer.layout.chromeHeight *
      CONFIG.workstation.VSCODE_SCROLLBAR_MIN_THUMB_MULT,
  );
  const maxScroll = totalAmount - visibleAmount;
  const thumbStart =
    trackStart + (trackLength - thumbLength) * (scroll / maxScroll);

  return {
    kind,
    orientation,
    crossPosition,
    trackStart,
    trackLength,
    thumbStart,
    thumbLength,
    maxScroll,
  } satisfies ScrollbarGeometry;
}

function getSelectedLines(renderer: VSCodeRenderer) {
  const selected = renderer.selectedPath
    ? findFile(renderer.root, renderer.selectedPath)
    : null;
  return selected?.file
    ? selected.file.content.replaceAll("\r\n", "\n").split("\n")
    : [];
}

export function getScrollbarGeometries(
  renderer: VSCodeRenderer,
  metrics = getMetrics(renderer),
) {
  const treeVisibleRows =
    (metrics.treeBottom - metrics.treeTop) / metrics.treeRowHeight;
  const lines = getSelectedLines(renderer);
  const editorVisibleLines =
    (metrics.codeBottom - metrics.codeTop) / metrics.codeLineHeight;
  const longestLine = lines.reduce(
    (longest, line) => Math.max(longest, line.length),
    0,
  );
  const estimatedWidth = longestLine * metrics.codeFontSize * 0.61;
  const availableWidth =
    metrics.editorWidth - metrics.lineNumberWidth - metrics.codePadding * 2;

  return [
    createScrollbarGeometry(
      renderer,
      "tree-y",
      "vertical",
      metrics.sidebarX + metrics.sidebarWidth,
      metrics.treeTop,
      metrics.treeBottom - metrics.treeTop,
      treeVisibleRows,
      renderer.rows.length,
      renderer.treeScroll,
    ),
    createScrollbarGeometry(
      renderer,
      "editor-y",
      "vertical",
      metrics.editorX + metrics.editorWidth,
      metrics.codeTop,
      metrics.codeBottom - metrics.codeTop,
      editorVisibleLines,
      lines.length,
      renderer.editorScrollY,
    ),
    createScrollbarGeometry(
      renderer,
      "editor-x",
      "horizontal",
      metrics.codeBottom,
      metrics.editorX + metrics.lineNumberWidth,
      metrics.editorWidth - metrics.lineNumberWidth,
      availableWidth,
      estimatedWidth,
      renderer.editorScrollX,
    ),
  ].filter((geometry): geometry is ScrollbarGeometry => geometry !== null);
}

function drawScrollbar(
  renderer: VSCodeRenderer,
  geometry: ScrollbarGeometry,
) {
  const { context } = renderer;
  const thickness =
    renderer.layout.chromeHeight *
    CONFIG.workstation.VSCODE_SCROLLBAR_THICKNESS_MULT;
  const alpha =
    renderer.activeScrollbar === geometry.kind
      ? CONFIG.workstation.VSCODE_SCROLLBAR_ACTIVE_ALPHA
      : renderer.hoveredScrollbar === geometry.kind
        ? CONFIG.workstation.VSCODE_SCROLLBAR_HOVER_ALPHA
        : CONFIG.workstation.VSCODE_SCROLLBAR_IDLE_ALPHA;
  context.fillStyle = `rgba(151, 151, 151, ${alpha})`;

  if (geometry.orientation === "vertical") {
    context.fillRect(
      geometry.crossPosition - thickness,
      geometry.thumbStart,
      thickness,
      geometry.thumbLength,
    );
  } else {
    context.fillRect(
      geometry.thumbStart,
      geometry.crossPosition - thickness,
      geometry.thumbLength,
      thickness,
    );
  }
}

function clampTreeScroll(renderer: VSCodeRenderer, metrics: EditorMetrics) {
  const visibleRows = (metrics.treeBottom - metrics.treeTop) / metrics.treeRowHeight;
  renderer.treeScroll = THREE.MathUtils.clamp(
    renderer.treeScroll,
    0,
    Math.max(0, renderer.rows.length - visibleRows),
  );
}

function drawSidebar(renderer: VSCodeRenderer, metrics: EditorMetrics) {
  const { context } = renderer;
  const sidebarRight = metrics.sidebarX + metrics.sidebarWidth;
  context.fillStyle = editorColor(context, "#181818");
  context.fillRect(
    metrics.sidebarX,
    metrics.contentTop,
    metrics.sidebarWidth,
    metrics.contentBottom - metrics.contentTop,
  );
  context.fillStyle = editorColor(context, "#2b2b2b");
  context.fillRect(sidebarRight - 1, metrics.contentTop, 1, metrics.contentBottom - metrics.contentTop);

  const labelX = metrics.sidebarX + metrics.treePadding;
  if (!renderer.layout.compact) {
    const labelY = metrics.contentTop + metrics.panelHeaderHeight * 0.32;
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.fillStyle = editorColor(context, "#bbbbbb");
    context.font = `500 ${metrics.treeFontSize * 0.82}px Arial`;
    context.fillText("FILES", labelX, labelY);
    context.fillStyle = editorColor(context, "#d7d7d7");
    context.font = `700 ${metrics.treeFontSize * 0.9}px Arial`;
    context.fillText("FOLIO-2026", labelX, labelY + metrics.treeFontSize * 1.55);
  }

  context.save();
  context.beginPath();
  context.rect(
    metrics.sidebarX,
    metrics.treeTop,
    metrics.sidebarWidth,
    metrics.treeBottom - metrics.treeTop,
  );
  context.clip();
  clampTreeScroll(renderer, metrics);
  const firstRow = Math.floor(renderer.treeScroll);
  const rowOffset = (renderer.treeScroll - firstRow) * metrics.treeRowHeight;
  const visibleRows = Math.ceil(
    (metrics.treeBottom - metrics.treeTop) / metrics.treeRowHeight,
  ) + 1;

  for (
    let rowIndex = firstRow;
    rowIndex < Math.min(renderer.rows.length, firstRow + visibleRows);
    rowIndex += 1
  ) {
    const row = renderer.rows[rowIndex];
    const y =
      metrics.treeTop +
      (rowIndex - firstRow) * metrics.treeRowHeight -
      rowOffset;
    const centerY = y + metrics.treeRowHeight / 2;
    const selected = row.node.path === renderer.selectedPath;
    const hovered = row.node.path === renderer.hoveredPath;

    if (selected || hovered) {
      context.fillStyle = editorColor(context, selected ? "#37373d" : "#2a2d2e");
      context.fillRect(
        metrics.sidebarX,
        y,
        metrics.sidebarWidth,
        metrics.treeRowHeight,
      );
    }

    const indent = metrics.treePadding + row.depth * metrics.treeFontSize * 1.18;
    const iconSize = metrics.treeFontSize * 0.85;
    const iconX = metrics.sidebarX + indent;

    if (row.node.type === "folder") {
      drawChevron(
        context,
        iconX + iconSize * 0.35,
        centerY,
        iconSize * 0.72,
        renderer.expanded.has(row.node.path),
      );
      drawFolder(
        context,
        iconX + iconSize * 1.05,
        centerY,
        iconSize,
      );
    } else {
      drawFileBadge(context, row.node, iconX + iconSize * 1.02, centerY, iconSize);
    }

    const labelX = iconX + iconSize * (renderer.layout.compact ? 2.65 : 2.15);
    const maxLabelWidth = sidebarRight - labelX - metrics.treePadding;
    context.fillStyle = editorColor(context, selected ? "#ffffff" : "#cccccc");
    context.font = `400 ${metrics.treeFontSize}px Arial`;
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.fillText(
      fitText(context, row.node.name, maxLabelWidth),
      labelX,
      centerY,
    );
  }

  context.restore();
  const treeScrollbar = getScrollbarGeometries(renderer, metrics).find(
    (geometry) => geometry.kind === "tree-y",
  );
  if (treeScrollbar) drawScrollbar(renderer, treeScrollbar);

  if (renderer.loadState !== "ready") {
    context.fillStyle = editorColor(context, "#9d9d9d");
    context.font = `400 ${metrics.treeFontSize}px Arial`;
    context.textAlign = "left";
    context.fillText(
      renderer.loadState === "loading"
        ? "Loading project…"
        : "Project files unavailable",
      labelX,
      metrics.treeTop + metrics.treeRowHeight,
    );
  }
}

function tokenColor(token: string) {
  if (token.startsWith("//") || token.startsWith("/*") || token.startsWith("<!--")) {
    return "#6a9955";
  }
  if (token.startsWith('"') || token.startsWith("'") || token.startsWith("`")) {
    return "#ce9178";
  }
  if (/^\d/.test(token)) return "#b5cea8";
  if (keywordPattern.test(token)) return "#c586c0";
  if (typePattern.test(token) || /^[A-Z][A-Za-z0-9_$]*$/.test(token)) {
    return "#4ec9b0";
  }
  return "#d4d4d4";
}

function drawCodeLine(
  context: CanvasRenderingContext2D,
  line: string,
  x: number,
  y: number,
) {
  const expandedLine = line.replaceAll("\t", "  ");
  let cursor = 0;
  let drawX = x;

  for (const match of expandedLine.matchAll(tokenPattern)) {
    const plain = expandedLine.slice(cursor, match.index);
    context.fillStyle = editorColor(context, "#d4d4d4");
    context.fillText(plain, drawX, y);
    drawX += context.measureText(plain).width;

    const token = match[0];
    context.fillStyle = editorColor(context, tokenColor(token));
    context.fillText(token, drawX, y);
    drawX += context.measureText(token).width;
    cursor = (match.index ?? 0) + token.length;
  }

  const tail = expandedLine.slice(cursor);
  context.fillStyle = editorColor(context, "#d4d4d4");
  context.fillText(tail, drawX, y);
}

function clampEditorScroll(
  renderer: VSCodeRenderer,
  metrics: EditorMetrics,
  lines: string[],
) {
  const visibleLines = (metrics.codeBottom - metrics.codeTop) / metrics.codeLineHeight;
  renderer.editorScrollY = THREE.MathUtils.clamp(
    renderer.editorScrollY,
    0,
    Math.max(0, lines.length - visibleLines),
  );
  const longestLine = lines.reduce((longest, line) => Math.max(longest, line.length), 0);
  const estimatedWidth = longestLine * metrics.codeFontSize * 0.61;
  const availableWidth =
    metrics.editorWidth - metrics.lineNumberWidth - metrics.codePadding * 2;
  renderer.editorScrollX = THREE.MathUtils.clamp(
    renderer.editorScrollX,
    0,
    Math.max(0, estimatedWidth - availableWidth),
  );
}

function drawEditor(renderer: VSCodeRenderer, metrics: EditorMetrics) {
  const { context } = renderer;
  context.fillStyle = editorColor(context, "#1e1e1e");
  context.fillRect(
    metrics.editorX,
    metrics.contentTop,
    metrics.editorWidth,
    metrics.contentBottom - metrics.contentTop,
  );
  context.fillStyle = editorColor(context, "#181818");
  context.fillRect(metrics.editorX, metrics.contentTop, metrics.editorWidth, metrics.tabHeight);
  context.fillStyle = editorColor(context, "#2b2b2b");
  context.fillRect(
    metrics.editorX,
    metrics.contentTop + metrics.tabHeight - 1,
    metrics.editorWidth,
    1,
  );

  const selected = renderer.selectedPath
    ? findFile(renderer.root, renderer.selectedPath)
    : null;

  if (!selected?.file) {
    context.fillStyle = editorColor(context, "#252526");
    context.font = `600 ${metrics.codeFontSize * 1.2}px Arial`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(
      renderer.loadState === "loading" ? "Loading source files…" : "Select a file",
      metrics.editorX + metrics.editorWidth / 2,
      metrics.contentTop + (metrics.contentBottom - metrics.contentTop) / 2,
    );
    return;
  }

  const tabWidth = Math.min(
    metrics.editorWidth * 0.34,
    Math.max(metrics.tabHeight * 3.4, selected.name.length * metrics.codeFontSize * 0.72),
  );
  context.fillStyle = editorColor(context, "#1e1e1e");
  context.fillRect(metrics.editorX, metrics.contentTop, tabWidth, metrics.tabHeight);
  context.fillStyle = editorColor(context, "#007acc");
  context.fillRect(metrics.editorX, metrics.contentTop, tabWidth, Math.max(2, metrics.tabHeight * 0.045));
  context.fillStyle = editorColor(context, fileColor(selected.name));
  context.beginPath();
  context.arc(
    metrics.editorX + metrics.codePadding,
    metrics.contentTop + metrics.tabHeight / 2,
    metrics.codeFontSize * 0.24,
    0,
    Math.PI * 2,
  );
  context.fill();
  context.fillStyle = editorColor(context, "#d7d7d7");
  context.font = `400 ${metrics.codeFontSize}px Arial`;
  context.textAlign = "left";
  context.textBaseline = "middle";
  context.fillText(
    fitText(
      context,
      selected.name,
      tabWidth - metrics.codePadding * 2.2,
    ),
    metrics.editorX + metrics.codePadding * 1.6,
    metrics.contentTop + metrics.tabHeight / 2,
  );

  context.fillStyle = editorColor(context, "#1e1e1e");
  context.fillRect(
    metrics.editorX,
    metrics.contentTop + metrics.tabHeight,
    metrics.editorWidth,
    metrics.breadcrumbHeight,
  );
  context.fillStyle = editorColor(context, "#a5a5a5");
  context.font = `400 ${metrics.codeFontSize * 0.9}px Arial`;
  context.fillText(
    selected.path.split("/").join("  ›  "),
    metrics.editorX + metrics.codePadding,
    metrics.contentTop + metrics.tabHeight + metrics.breadcrumbHeight / 2,
  );

  drawSource(renderer, metrics, selected.file);
}

const wrapped = new WeakMap<SourceFile, { columns: number; lines: string[]; numbers: string[] }>();

function wrapSource(file: SourceFile, columns: number) {
  const cached = wrapped.get(file);
  if (cached?.columns === columns) return cached;
  const lines: string[] = [];
  const numbers: string[] = [];
  file.content.split(/\r?\n/).forEach((line, index) => {
    let rest = line.replaceAll("\t", "  ");
    let label = String(index + 1);
    while (rest.length > columns) {
      const space = rest.lastIndexOf(" ", columns);
      const cut = space > columns / 2 ? space : columns;
      lines.push(rest.slice(0, cut));
      numbers.push(label);
      rest = "  " + rest.slice(cut).trimStart();
      label = "";
    }
    lines.push(rest);
    numbers.push(label);
  });
  const result = { columns, lines, numbers };
  wrapped.set(file, result);
  return result;
}

function drawSource(renderer: VSCodeRenderer, metrics: EditorMetrics, file: SourceFile) {
  const { context } = renderer;
  const columns = Math.max(10, Math.floor(
    (metrics.editorWidth - metrics.lineNumberWidth - 2 * metrics.codePadding) / (metrics.codeFontSize * .62),
  ));
  const rows = renderer.layout.compact ? wrapSource(file, columns) : null;
  const lines = rows?.lines ?? file.content.replaceAll("\r\n", "\n").split("\n");
  clampEditorScroll(renderer, metrics, lines);
  context.save();
  context.beginPath();
  context.rect(
    metrics.editorX,
    metrics.codeTop,
    metrics.editorWidth,
    metrics.codeBottom - metrics.codeTop,
  );
  context.clip();
  context.fillStyle = editorColor(context, "#1e1e1e");
  context.fillRect(
    metrics.editorX,
    metrics.codeTop,
    metrics.editorWidth,
    metrics.codeBottom - metrics.codeTop,
  );
  context.font = `400 ${metrics.codeFontSize}px SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
  context.textBaseline = "middle";
  const firstLine = Math.floor(renderer.editorScrollY);
  const lineOffset = (renderer.editorScrollY - firstLine) * metrics.codeLineHeight;
  const visibleLines = Math.ceil(
    (metrics.codeBottom - metrics.codeTop) / metrics.codeLineHeight,
  ) + 1;
  const codeX =
    metrics.editorX +
    metrics.lineNumberWidth +
    metrics.codePadding -
    renderer.editorScrollX;

  for (
    let lineIndex = firstLine;
    lineIndex < Math.min(lines.length, firstLine + visibleLines);
    lineIndex += 1
  ) {
    const y =
      metrics.codeTop +
      (lineIndex - firstLine) * metrics.codeLineHeight -
      lineOffset +
      metrics.codeLineHeight / 2;
    context.fillStyle = editorColor(context, "#858585");
    context.textAlign = "right";
    context.fillText(
      rows?.numbers[lineIndex] ?? String(lineIndex + 1),
      metrics.editorX + metrics.lineNumberWidth - metrics.codePadding * 0.35,
      y,
    );
    context.textAlign = "left";
    drawCodeLine(context, lines[lineIndex], codeX, y);
  }

  context.restore();
  if (rows) {
    const height = metrics.codeBottom - metrics.codeTop;
    const bar = createScrollbarGeometry(renderer, "editor-y", "vertical", metrics.editorX + metrics.editorWidth,
      metrics.codeTop, height, height / metrics.codeLineHeight, rows.lines.length, renderer.editorScrollY);
    if (bar) drawScrollbar(renderer, bar);
    return;
  }
  for (const scrollbar of getScrollbarGeometries(renderer, metrics)) {
    if (scrollbar.kind !== "tree-y") drawScrollbar(renderer, scrollbar);
  }
}

function drawMobileEditor(renderer: VSCodeRenderer, metrics: EditorMetrics) {
  const { layout, context, showFiles, selectedPath } = renderer;
  const file = selectedPath ? findFile(renderer.root, selectedPath)?.file : null;
  const { x, y, width, height, chromeHeight } = layout;
  const font = metrics.codeFontSize;
  const cy = y + chromeHeight / 2;
  context.fillStyle = editorColor(context, "#1e1e1e");
  context.fillRect(x, y, width, height);
  if (showFiles) drawSidebar(renderer, metrics);
  else if (file) drawSource(renderer, metrics, file);
  else {
    context.font = `500 ${font}px Arial`;
    context.textAlign = "center";
    context.fillStyle = editorColor(context, "#ddd");
    context.fillText(renderer.loadState === "error" ? "Project unavailable" : "Loading files…", x + width / 2, y + height / 2);
  }

  context.fillStyle = editorColor(context, "#161616");
  context.fillRect(x, y, width, chromeHeight);
  context.fillStyle = editorColor(context, "#007acc");
  context.fillRect(x, metrics.contentTop - font * .16, width, font * .16);
  context.fillStyle = editorColor(context, "#65bfff");
  context.font = `600 ${font * 1.08}px Arial`;
  context.textAlign = "left";
  context.textBaseline = "middle";
  context.fillText(showFiles ? "‹ Code" : "Files", x + font * 1.05, cy);
  context.fillStyle = editorColor(context, "#efefef");
  context.textAlign = "center";
  const name = showFiles ? "FOLIO-2026" : file?.path.split("/").pop() ?? "Visual Studio Code";
  context.fillText(fitText(context, name, width * .54), x + width / 2, cy);
  const closeX = x + width - chromeHeight * .64;
  context.strokeStyle = editorColor(context, "#efefef");
  context.lineWidth = font * .16;
  context.lineCap = "round";
  context.beginPath();
  for (const sign of [-1, 1]) {
    context.moveTo(closeX - font * .42, cy - sign * font * .42);
    context.lineTo(closeX + font * .42, cy + sign * font * .42);
  }
  context.stroke();
  if (renderer.focus === "minimize") focusWindowControl(context, closeX, cy, font * .55);
}

export function drawVSCodeRenderer(renderer: VSCodeRenderer) {
  const { context, canvas, layout } = renderer;
  if (renderer.dark === false) lightEditors.add(context);
  else lightEditors.delete(context);
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.save();
  context.beginPath();
  context.roundRect(
    layout.x,
    layout.y,
    layout.width,
    layout.height,
    layout.compact ? 0 : layout.chromeHeight * 0.34,
  );
  context.clip();
  const metrics = getMetrics(renderer);
  if (layout.compact) drawMobileEditor(renderer, metrics);
  else {
    drawChrome(renderer);
    drawSidebar(renderer, metrics);
    drawEditor(renderer, metrics);
  }
  if (renderer.focus === "files" || renderer.focus === "source") {
    const files = renderer.focus === "files";
    const x = files ? metrics.sidebarX : metrics.editorX;
    const width = files ? metrics.sidebarWidth : metrics.editorWidth;
    const stroke = Math.max(2, layout.chromeHeight * .055);
    focusFrame(context, x + stroke, metrics.contentTop + stroke, width - stroke * 2,
      metrics.contentBottom - metrics.contentTop - stroke * 2, stroke * 2, stroke);
  }
  context.restore();
  context.strokeStyle = editorColor(context, "#303030");
  context.lineWidth = Math.max(1, layout.chromeHeight * 0.024);
  context.beginPath();
  context.roundRect(
    layout.x,
    layout.y,
    layout.width,
    layout.height,
    layout.compact ? 0 : layout.chromeHeight * 0.34,
  );
  context.stroke();
  markTexture(renderer);
}

export function createVSCodeRenderer({
  width,
  height,
  layout,
  controlsScale,
}: {
  width: number;
  height: number;
  layout: EditorWindowLayout;
  controlsScale: number;
}) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");

  if (!context) return null;

  canvas.width = width;
  canvas.height = height;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  const renderer: VSCodeRenderer = {
    canvas,
    context,
    texture,
    layout,
    controlsScale,
    root: createRoot(),
    expanded: new Set(["src", "src/app"]),
    rows: [],
    selectedPath: null,
    showFiles: false,
    hoveredPath: null,
    treeScroll: 0,
    editorScrollY: 0,
    editorScrollX: 0,
    hoveredScrollbar: null,
    activeScrollbar: null,
    sourceVersion: null,
    loadState: "loading",
  };
  drawVSCodeRenderer(renderer);
  return renderer;
}

export function captureVSCodeSession(
  renderer: VSCodeRenderer,
): VSCodeSessionSnapshot {
  return {
    expanded: [...renderer.expanded],
    selectedPath: renderer.selectedPath,
    treeScroll: renderer.treeScroll,
    editorScrollY: renderer.editorScrollY,
    editorScrollX: renderer.editorScrollX,
    loadState: renderer.loadState,
  };
}

export function restoreVSCodeSession(
  renderer: VSCodeRenderer,
  session: VSCodeSessionSnapshot,
) {
  renderer.expanded = new Set(session.expanded);
  renderer.rows = flattenTree(renderer.root, renderer.expanded);
  if (
    session.selectedPath === null ||
    findFile(renderer.root, session.selectedPath)?.file
  ) {
    renderer.selectedPath = session.selectedPath;
  }
  renderer.treeScroll = session.treeScroll;
  renderer.editorScrollY = session.editorScrollY;
  renderer.editorScrollX = session.editorScrollX;
  renderer.hoveredPath = null;
  renderer.hoveredScrollbar = null;
  renderer.activeScrollbar = null;
  if (renderer.sourceVersion === null) renderer.loadState = session.loadState;
  drawVSCodeRenderer(renderer);
}

function expandAncestors(renderer: VSCodeRenderer, path: string) {
  const parts = path.split("/");
  for (let index = 1; index < parts.length; index += 1) {
    renderer.expanded.add(parts.slice(0, index).join("/"));
  }
}

export function setVSCodeSources(
  renderer: VSCodeRenderer,
  manifest: SourceManifest,
) {
  if (manifest.version && renderer.sourceVersion === manifest.version) return;

  const previousSelectedPath = renderer.selectedPath;
  renderer.root = buildTree(manifest.files);
  renderer.sourceVersion = manifest.version ?? null;
  renderer.loadState = "ready";
  const preferredPath =
    previousSelectedPath && findFile(renderer.root, previousSelectedPath)?.file
      ? previousSelectedPath
      : manifest.files.some((file) => file.path === "src/app/page.tsx")
        ? "src/app/page.tsx"
        : manifest.files[0]?.path ?? null;
  renderer.selectedPath = preferredPath;

  if (preferredPath) expandAncestors(renderer, preferredPath);
  renderer.rows = flattenTree(renderer.root, renderer.expanded);
  drawVSCodeRenderer(renderer);
}

export function setVSCodeLoadError(renderer: VSCodeRenderer) {
  renderer.loadState = "error";
  drawVSCodeRenderer(renderer);
}

function getTreeRowAt(
  renderer: VSCodeRenderer,
  metrics: EditorMetrics,
  y: number,
) {
  if (y < metrics.treeTop || y > metrics.treeBottom) return null;
  const index = Math.floor(
    renderer.treeScroll + (y - metrics.treeTop) / metrics.treeRowHeight,
  );
  return renderer.rows[index] ?? null;
}

function getScrollbarAt(
  renderer: VSCodeRenderer,
  x: number,
  y: number,
) {
  const hitRadius =
    renderer.layout.chromeHeight * CONFIG.workstation.VSCODE_SCROLLBAR_HIT_MULT;

  return (
    getScrollbarGeometries(renderer).find((geometry) => {
      if (geometry.orientation === "vertical") {
        return (
          Math.abs(x - geometry.crossPosition) <= hitRadius &&
          y >= geometry.trackStart &&
          y <= geometry.trackStart + geometry.trackLength
        );
      }

      return (
        Math.abs(y - geometry.crossPosition) <= hitRadius &&
        x >= geometry.trackStart &&
        x <= geometry.trackStart + geometry.trackLength
      );
    }) ?? null
  );
}

function setScrollbarScroll(
  renderer: VSCodeRenderer,
  kind: VSCodeScrollbarKind,
  scroll: number,
) {
  const metrics = getMetrics(renderer);

  if (kind === "tree-y") {
    renderer.treeScroll = scroll;
    clampTreeScroll(renderer, metrics);
    return;
  }

  if (kind === "editor-y") {
    renderer.editorScrollY = scroll;
  } else {
    renderer.editorScrollX = scroll;
  }

  clampEditorScroll(renderer, metrics, getSelectedLines(renderer));
}

function updateScrollbarFromPointer(
  renderer: VSCodeRenderer,
  drag: VSCodeScrollbarDrag,
  x: number,
  y: number,
) {
  const geometry = getScrollbarGeometries(renderer).find(
    (candidate) => candidate.kind === drag.kind,
  );
  if (!geometry) return false;

  const pointerPosition = geometry.orientation === "vertical" ? y : x;
  const thumbTravel = geometry.trackLength - geometry.thumbLength;
  const thumbStart = THREE.MathUtils.clamp(
    pointerPosition - drag.grabOffset,
    geometry.trackStart,
    geometry.trackStart + thumbTravel,
  );
  const scroll =
    thumbTravel > 0
      ? ((thumbStart - geometry.trackStart) / thumbTravel) * geometry.maxScroll
      : 0;
  setScrollbarScroll(renderer, drag.kind, scroll);
  drawVSCodeRenderer(renderer);
  return true;
}

export function beginVSCodeScrollbarDrag(
  renderer: VSCodeRenderer,
  x: number,
  y: number,
) {
  const geometry = getScrollbarAt(renderer, x, y);
  if (!geometry) return null;

  const pointerPosition = geometry.orientation === "vertical" ? y : x;
  const insideThumb =
    pointerPosition >= geometry.thumbStart &&
    pointerPosition <= geometry.thumbStart + geometry.thumbLength;
  const drag = {
    kind: geometry.kind,
    grabOffset: insideThumb
      ? pointerPosition - geometry.thumbStart
      : geometry.thumbLength / 2,
  } satisfies VSCodeScrollbarDrag;
  renderer.activeScrollbar = geometry.kind;
  renderer.hoveredScrollbar = geometry.kind;

  if (!insideThumb) {
    updateScrollbarFromPointer(renderer, drag, x, y);
  } else {
    drawVSCodeRenderer(renderer);
  }

  return drag;
}

export function updateVSCodeScrollbarDrag(
  renderer: VSCodeRenderer,
  drag: VSCodeScrollbarDrag,
  x: number,
  y: number,
) {
  return updateScrollbarFromPointer(renderer, drag, x, y);
}

export function endVSCodeScrollbarDrag(renderer: VSCodeRenderer) {
  if (!renderer.activeScrollbar) return;
  renderer.activeScrollbar = null;
  drawVSCodeRenderer(renderer);
}

export function updateVSCodeHover(
  renderer: VSCodeRenderer,
  x: number | null,
  y: number | null,
  focus?: EditorTarget,
) {
  const changed = renderer.focus !== focus;
  renderer.focus = focus;
  if (renderer.layout.compact) {
    if (changed) {
      if (focus === "files" || focus === "source") renderer.showFiles = focus === "files";
      drawVSCodeRenderer(renderer);
    }
    return;
  }
  const metrics = getMetrics(renderer);
  const scrollbar =
    x !== null && y !== null ? getScrollbarAt(renderer, x, y) : null;
  const row =
    !scrollbar &&
    x !== null &&
    y !== null &&
    x >= metrics.sidebarX &&
    x <= metrics.sidebarX + metrics.sidebarWidth
      ? getTreeRowAt(renderer, metrics, y)
      : null;
  const hoveredPath = row?.node.path ?? null;
  const hoveredScrollbar = scrollbar?.kind ?? null;

  if (
    !changed && hoveredPath === renderer.hoveredPath &&
    hoveredScrollbar === renderer.hoveredScrollbar
  ) {
    return;
  }
  renderer.hoveredPath = hoveredPath;
  renderer.hoveredScrollbar = hoveredScrollbar;
  drawVSCodeRenderer(renderer);
}

function openFile(renderer: VSCodeRenderer, path: string) {
  renderer.selectedPath = path;
  renderer.showFiles = false;
  renderer.editorScrollY = 0;
  renderer.editorScrollX = 0;
}

export function revealSourceFile(renderer: VSCodeRenderer, path: string) {
  if (!findFile(renderer.root, path)?.file) return;
  expandAncestors(renderer, path);
  renderer.rows = flattenTree(renderer.root, renderer.expanded);
  const metrics = getMetrics(renderer);
  const row = renderer.rows.findIndex(item => item.node.path === path);
  const visible = (metrics.treeBottom - metrics.treeTop) / metrics.treeRowHeight;
  renderer.treeScroll = Math.min(row, Math.max(renderer.treeScroll, row + 1 - visible));
  clampTreeScroll(renderer, metrics);
  openFile(renderer, path);
  if (renderer.layout.compact && renderer.focus === "files") renderer.showFiles = true;
  drawVSCodeRenderer(renderer);
}

export function scrollSourceFile(renderer: VSCodeRenderer, key: string) {
  const metrics = getMetrics(renderer);
  const page = Math.max(1, Math.floor((metrics.codeBottom - metrics.codeTop) / metrics.codeLineHeight) - 1);
  switch (key) {
    case "ArrowUp": renderer.editorScrollY--; break;
    case "ArrowDown": renderer.editorScrollY++; break;
    case "PageUp": renderer.editorScrollY -= page; break;
    case "PageDown": renderer.editorScrollY += page; break;
    case "Home": renderer.editorScrollY = renderer.editorScrollX = 0; break;
    case "End": renderer.editorScrollY = Number.MAX_SAFE_INTEGER; break;
    case "ArrowLeft": renderer.editorScrollX -= metrics.codeFontSize * 2; break;
    case "ArrowRight": renderer.editorScrollX += metrics.codeFontSize * 2; break;
    default: return false;
  }
  renderer.showFiles = false;
  drawVSCodeRenderer(renderer);
  return true;
}

export function handleVSCodeClick(
  renderer: VSCodeRenderer,
  x: number,
  y: number,
) {
  const metrics = getMetrics(renderer);
  if (renderer.layout.compact) {
    if (y < metrics.contentTop && x < renderer.canvas.width * .28) {
      renderer.showFiles = !renderer.showFiles;
      drawVSCodeRenderer(renderer);
      return true;
    }
    if (!renderer.showFiles) return false;
  }
  if (x < metrics.sidebarX || x > metrics.sidebarX + metrics.sidebarWidth) {
    return false;
  }

  const row = getTreeRowAt(renderer, metrics, y);
  if (!row) return false;

  if (row.node.type === "folder") {
    if (renderer.expanded.has(row.node.path)) {
      renderer.expanded.delete(row.node.path);
    } else {
      renderer.expanded.add(row.node.path);
    }
    renderer.rows = flattenTree(renderer.root, renderer.expanded);
    clampTreeScroll(renderer, metrics);
  } else {
    openFile(renderer, row.node.path);
  }

  drawVSCodeRenderer(renderer);
  return true;
}

export function handleVSCodeWheel(
  renderer: VSCodeRenderer,
  x: number,
  y: number,
  deltaX: number,
  deltaY: number,
) {
  const metrics = getMetrics(renderer);
  const insideWindow =
    x >= renderer.layout.x &&
    x <= renderer.layout.x + renderer.layout.width &&
    y >= metrics.contentTop &&
    y <= metrics.contentBottom;

  if (!insideWindow) return false;

  if (renderer.layout.compact ? renderer.showFiles : x <= metrics.sidebarX + metrics.sidebarWidth) {
    renderer.treeScroll += deltaY / metrics.treeRowHeight;
    clampTreeScroll(renderer, metrics);
  } else {
    renderer.editorScrollY += deltaY / metrics.codeLineHeight;
    if (!renderer.layout.compact) renderer.editorScrollX += deltaX;
  }

  drawVSCodeRenderer(renderer);
  return true;
}
