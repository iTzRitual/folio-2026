import { notFound } from "next/navigation";
import { MobileFrame } from "./MobileFrame";

export default function MobilePreview() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <main className="grid h-dvh place-items-center overflow-hidden bg-neutral-800">
      <MobileFrame />
    </main>
  );
}
