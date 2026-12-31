import { Suspense } from "react";
import Home from "../../page";
import { CvPreview } from "./CvPreview";

export const metadata = {
  title: "Messages · Natan Mokrzycki",
  robots: { index: false, follow: false },
};

export default function MessagePreview() {
  return <Suspense fallback={null}><CvPreview><Home /></CvPreview></Suspense>;
}
