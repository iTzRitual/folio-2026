import { Suspense } from "react";
import { ToolboxLab } from "./ToolboxLab";

export const metadata = {
  title: "My toolbox · Natan Mokrzycki",
  robots: { index: false, follow: false },
};

export default function ToolboxPage() {
  return <Suspense><ToolboxLab /></Suspense>;
}
