import { HandPreview } from "./HandPreview";

export const metadata = {
  title: "Hands · Natan Mokrzycki",
  robots: { index: false, follow: false },
};

export default async function HandLab({ searchParams }: {
  searchParams: Promise<{ set?: string }>;
}) {
  const { set } = await searchParams;
  return <HandPreview initial={set === "b" || set === "c" ? set : "a"} />;
}
