"use client";

import { useEffect, useState } from "react";
import { readClock } from "@/lib/portfolioClock";
import { HeaderItem } from "./HeaderItem";

interface ClockProps {
  position: [number, number, number];
  calculatedFontSize: number;
  pixelFontSize: number;
  startTrigger: boolean;
  delay: number;
}

export function Clock({
  position,
  calculatedFontSize,
  pixelFontSize,
  startTrigger,
  delay,
}: ClockProps) {
  const [label, setLabel] = useState(() => readClock(new Date()));

  useEffect(() => {
    const id = window.setInterval(() => setLabel(readClock(new Date())), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <HeaderItem
      text={label}
      position={position}
      anchorX="left"
      calculatedFontSize={calculatedFontSize}
      pixelFontSize={pixelFontSize}
      startTrigger={startTrigger}
      delay={delay}
      revealMode="fade"
    />
  );
}
