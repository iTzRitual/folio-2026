export const icons = {
  Codex: "/media/workstation/tools/ChatGPT.png",
  Claude: "/media/workstation/tools/Claude.png",
  Gemini: "/media/workstation/tools/Gemini.png",
  "VS Code": "/media/workstation/vscode-icon.png",
  Figma: "/media/workstation/tools/Figma.png",
  Blender: "/media/workstation/tools/Blender.png",
};

function tile(label: string, mark: string, size: number, background = "#fff", scale = 74) {
  const src = mark.startsWith("/") ? mark : "/media/workstation/tools/stack/" + mark;
  return { label, src, size, background, scale };
}

export const tiles = [
  tile("Git", "git.svg", 62),
  tile("CSS", "css.svg", 61, "#639", 100),
  tile("PostgreSQL", "postgresql.svg", 61),
  tile("WordPress", "wordpress.svg", 64),
  tile("Vercel", "vercel.svg", 59, "#111", 65),
  tile("React Native", "reactnative.svg", 70, "#17304d", 80),
  tile("Postman", "postman.png", 60, "#ff6c37", 121),
  tile("Adobe Premiere", "premierepro.svg", 66, "#00005b", 100),
  tile("HTML", "html5.svg", 61),
  tile("Material UI", "materialui.svg", 57),
  tile("Jest", "jest.svg", 56, "#fff", 163),
  tile("Shopify Liquid", "shopify.svg", 58, "#96bf48", 64),
  tile("React Hook Form", "reacthookform.png", 56, "#ec5990", 100),
  tile("Strapi", "strapi.svg", 58, "#4945ff", 100),
  tile("OVHcloud", "ovh.svg", 56),
  tile("Storybook", "storybook.svg", 60),
  tile("MySQL", "mysql.svg", 59),
  tile("styled-components", "styledcomponents.svg", 58, "#fff", 78),
  tile("DigitalOcean", "digitalocean.svg", 57),
  tile("WebGL", "webgl.svg", 64, "#fff", 90),
  tile("Docker", "docker.png", 64, "#2496ed", 121),
  tile("React Three Fiber", "react.svg", 67, "#302251", 78),
  tile("Playwright", "playwright.svg", 60),
  tile("Adobe After Effects", "aftereffects.svg", 67, "#00005b", 100),
  tile("C#", "csharp.svg", 65),
  tile("SQLite", "sqlite.svg", 63),
  tile("WooCommerce", "woo.svg", 64, "#fff", 84),
  tile("PHP", "php.svg", 58, "#4f5b93", 100),
  tile("Zustand", "zustand.webp", 60, "#f7e9d8", 80),
  tile("GSAP", "gsap.png", 73, "#000", 100),
  tile("JavaScript", "javascript.svg", 72, "#f0db4f", 100),
  tile("Next.js", "nextjs.svg", 73, "#080808", 93),
  tile("VS Code", icons["VS Code"], 73, "#fff", 119),
  tile("Blender", icons.Blender, 72, "#fff", 90),
  tile("Tailwind CSS", "tailwindcss.svg", 69, "#102442"),
  tile("Figma", icons.Figma, 78, "#fff", 119),
  tile("TypeScript", "typescript.svg", 79, "#3178c6", 99),
  tile("React", "react.svg", 78, "#1c232b", 81),
  tile("Three.js", "threejs.svg", 80),
  tile("Motion", "motion.svg", 80, "#0b0b0c", 100),
  tile("Claude", icons.Claude, 91, "#d97757", 121),
  tile("Codex", icons.Codex, 91, "#fafafa", 121),
  tile("Gemini", icons.Gemini, 91, "#fff", 77),
];

export const stackTitle = "Tech stack";
export const stackSubtitle = "But does it even matter anymore?";
export const stackBack = { id: "tools-back", label: "Back to sections", x: 20, y: 6, width: 136, height: 120 };

export const field = (compact: boolean) => compact ? { width: 564, height: 768 } : { width: 736, height: 576 };

export const unit = 72;
