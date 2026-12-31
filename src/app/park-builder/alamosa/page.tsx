"use client";

import dynamic from "next/dynamic";

const Placement = dynamic(() => import("./Placement"), { ssr: false });

export default function Alamosa() {
  return <Placement />;
}
