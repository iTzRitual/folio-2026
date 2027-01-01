import { icons } from "./studies";

function tile(label: string, mark: string, size: number, background = "#fff", scale = 74, invert = false) {
  const src = mark.startsWith("/") ? mark : "/media/workstation/tools/stack/" + mark + ".svg";
  return { label, src, size, background, scale, invert };
}

export const tiles = [
  tile("Git", "git", 64),
  tile("CSS", "css3", 62),
  tile("PostgreSQL", "postgresql", 65),
  tile("WordPress", "wordpress", 66),
  tile("Vercel", "vercel", 62, "#111", 65, true),
  tile("React Native", "reactnative", 73, "#17304d", 80),
  tile("Postman", "postman", 63, "#ff6c37", 92),
  tile("Adobe Premiere Pro", "premierepro", 66, "#2a0634", 105),
  tile("HTML", "html5", 63),
  tile("Motion", "motion", 64, "#fff312"),
  tile("Jest", "jest", 59),
  tile("Shopify Liquid", "shopify", 61, "#96bf48", 64, true),
  tile("React Hook Form", "reacthookform", 60, "#ec5990", 68, true),
  tile("Strapi", "strapi", 62, "#4945ff", 59, true),
  tile("OVHcloud", "ovh", 58, "#10396a", 68, true),
  tile("Storybook", "storybook", 63),
  tile("MySQL", "mysql", 62),
  tile("styled-components", "styledcomponents", 61, "#292337", 86),
  tile("DigitalOcean", "digitalocean", 60),
  tile("WebGL", "webgl", 67, "#fff", 90),
  tile("Docker", "docker", 66),
  tile("React Three Fiber", "react", 71, "#302251", 78),
  tile("Playwright", "playwright", 64),
  tile("Adobe After Effects", "aftereffects", 69, "#1f0740", 106),
  tile("GSAP", "gsap", 75, "#a9f04e"),
  tile("JavaScript", "javascript", 74, "#f0db4f", 100),
  tile("Next.js", "nextjs", 76, "#080808", 93),
  tile("VS Code", icons["VS Code"], 76, "#fff", 119),
  tile("Blender", icons.Blender, 74, "#fff", 90),
  tile("Tailwind CSS", "tailwindcss", 71, "#102442"),
  tile("Figma", icons.Figma, 80, "#fff", 119),
  tile("TypeScript", "typescript", 81, "#3178c6", 99),
  tile("React", "react", 80, "#1c232b", 81),
  tile("Three.js", "threejs", 82),
  tile("Claude", icons.Claude, 94, "#d97757", 121),
  tile("Codex", icons.Codex, 94, "#fafafa", 121),
  tile("Gemini", icons.Gemini, 94, "#fff", 77),
];
