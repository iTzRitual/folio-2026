"use client";

import dynamic from "next/dynamic";

const Editor = dynamic(() => import("./Editor"), {
  ssr: false,
  loading: () => <div lang="pl" style={{ background: "#16191c", color: "white", height: "100dvh", display: "grid", placeItems: "center" }}>
    Wczytuję park…
  </div>,
});

export default function Page() {
  return <Editor />;
}
