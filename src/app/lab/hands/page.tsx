import { existsSync } from "node:fs";
import { join } from "node:path";
import { HandPreview } from "./HandPreview";

export const metadata = {
  title: "Hands · Natan Mokrzycki",
  robots: { index: false, follow: false },
};

export default async function HandLab({ searchParams }: {
  searchParams: Promise<{ set?: string }>;
}) {
  const { set } = await searchParams;
  const local = process.env.NODE_ENV === "development"
    && ["paper.glb", "phone.glb"].every(file => existsSync(join(process.cwd(), "raw/hands-e", file)));
  const initial = set === "a" || set === "b" || set === "c" || set === "d" || (local && set === "e") ? set : "b";
  return <HandPreview initial={initial} local={local} />;
}
