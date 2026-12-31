"use client";

import { useSyncExternalStore } from "react";
import { WorkPreviewContext, type WorkVariant } from "@/context/WorkPreviewContext";
import Home from "../../page";
import { WorkVariants, variants } from "./WorkVariants";

function readVariant(): WorkVariant {
  const key = new URLSearchParams(location.search).get("variant")?.toUpperCase();
  return variants.find(item => item.key === key)?.key ?? "A";
}

function subscribe(notify: () => void) {
  window.addEventListener("popstate", notify);
  window.addEventListener("work-variant", notify);
  return () => {
    window.removeEventListener("popstate", notify);
    window.removeEventListener("work-variant", notify);
  };
}

export function WorkPreview() {
  const variant = useSyncExternalStore(subscribe, readVariant, (): WorkVariant => "A");
  return (
    <WorkPreviewContext.Provider value={variant}>
      <Home />
      {(process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_FOLIO_STUDIES === "1") &&
        <WorkVariants variant={variant} />}
    </WorkPreviewContext.Provider>
  );
}
