"use client";

import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { consumeKeyboardNavigation } from "./keyboard-navigation";

export function ResultsArrivalFocus({
  destination,
  children,
}: {
  destination: string;
  children: ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const source = consumeKeyboardNavigation("results", destination);
    if (
      source === null ||
      !document.hasFocus() ||
      (document.activeElement !== document.body && document.activeElement !== source)
    )
      return;
    const heading = frame.current?.querySelector<HTMLHeadingElement>("h1");
    if (heading === null || heading === undefined) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }, [destination]);
  return <div ref={frame}>{children}</div>;
}
