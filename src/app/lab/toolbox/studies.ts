import { assistants } from "@/lib/crtApps/toolbox";
import { projectsData, thesisAppendix } from "@/data/content";

export const variants = ["A", "B", "C"] as const;
export type Variant = typeof variants[number];

export const icons = {
  ...assistants,
  "VS Code": "/media/workstation/vscode-icon.png",
  Figma: "/media/workstation/tools/Figma.png",
  Blender: "/media/workstation/tools/Blender.png",
};
export type Tool = keyof typeof icons;
export const tools = Object.keys(icons) as Tool[];

export const favorites: Record<Tool, string> = {
  Codex: "For the first pass, the tests and the other 37 passes.",
  Claude: "A second opinion on the first 38 passes.",
  Gemini: "The deciding vote.",
  "VS Code": "Web apps, native apps and the occasional shader.",
  Figma: "From the first wireframe to the last icon.",
  Blender: "I modeled the controller for my master’s thesis here.",
};

export const languages = [
  ["Polish", "Codex, Claude & Gemini", "„Jeszcze dwa piksele w lewo.”"],
  ["TypeScript / JS", "React, Next.js, React Native", "element.style.left = (x - 2) + 'px';"],
  ["HTML / CSS", "UI, layouts, motion", "transform: translateX(-2px);"],
  ["GLSL", "Three.js, WebGL", "gl_Position.x -= 4.0 * gl_Position.w / width;"],
  ["C# / SQL", "Integrations, SQLite", "UPDATE layout SET x = x - 2 WHERE id = 1;"],
];

export const files: { name: string; stack: string; app: Tool; opensWith: Tool }[] = [
  { name: "Folio.tsx", stack: "TypeScript, React, Next.js", app: "VS Code", opensWith: "Codex" },
  { name: "Scanner.tsx", stack: "React Native, SQLite", app: "VS Code", opensWith: "Claude" },
  { name: "Sparkball.fig", stack: "Figma, After Effects", app: "Figma", opensWith: "Gemini" },
  { name: "Controller.blend", stack: "Blender, Three.js", app: "Blender", opensWith: "Claude" },
  { name: "Glass.glsl", stack: "GLSL, WebGL", app: "VS Code", opensWith: "Codex" },
  { name: "Sync.cs", stack: "C#, SQL, ERP integrations", app: "VS Code", opensWith: "Gemini" },
];

function preview(slug: string) {
  return projectsData.find(project => project.slug === slug)!.preview;
}

export const sessions = [
  {
    name: "Folio 2026", preview: preview("folio-2026"), app: "VS Code",
    stack: "TypeScript, Next.js, Three.js, GLSL, GSAP",
    history: [
      "Move the skull two pixels to the left.",
      "Is the skull still off-centre?",
      "Compare these two screenshots.",
      "Put it back.",
    ],
  },
  {
    name: "MagScan", preview: preview("magscan"), app: "VS Code",
    stack: "TypeScript, React Native, SQL, SQLite",
    history: [
      "Save the order locally if Wi-Fi drops.",
      "What if the connection drops twice?",
      "How far does Wi-Fi reach in a warehouse?",
      "Assume it ends at aisle two.",
    ],
  },
  {
    name: "Sparkball", preview: preview("sparkball"), app: "Figma",
    stack: "After Effects, UI design, motion",
    history: [
      "Make the button feel faster.",
      "Can an animation be too fast?",
      "How long is a blink in milliseconds?",
      "Try half a blink.",
    ],
  },
  {
    name: "Controller", preview: thesisAppendix.project.preview, app: "Blender",
    stack: "Three.js, React Three Fiber, Zustand",
    history: [
      "Let me change the colour of every part.",
      "Which colours go well together?",
      "Show me 20 more combinations.",
      "I think I like the original white.",
    ],
  },
] as const;
export const historyApps = ["Codex", "Claude", "Gemini", "Codex"] as const;
