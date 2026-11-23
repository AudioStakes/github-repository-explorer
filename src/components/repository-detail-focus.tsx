"use client";

import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { consumeKeyboardNavigation } from "./keyboard-navigation";

export function RepositoryDetailFocus({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const focusedLink = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    const container = frame.current;
    if (container === null) return;
    const source = consumeKeyboardNavigation(
      "repository",
      window.location.pathname + window.location.search,
    );
    // Activity can hide the previous route after this effect, while its link still has focus.
    if (
      source !== null &&
      document.hasFocus() &&
      (document.activeElement === document.body || document.activeElement === source)
    ) {
      container.closest<HTMLElement>("main")?.focus({ preventScroll: true });
    }
    // A streamed Suspense fallback is replaced, including its focused breadcrumb node.
    const observer = new MutationObserver(() => {
      const previous = focusedLink.current;
      if (previous === null || previous.isConnected || document.activeElement !== document.body)
        return;
      focusedLink.current = null;
      const breadcrumb = previous.closest("li")?.getAttribute("data-repository-breadcrumb");
      const replacement = Array.from(
        container.querySelectorAll<HTMLAnchorElement>('nav[aria-label="パンくず"] a'),
      ).find(
        (link) =>
          breadcrumb !== undefined &&
          breadcrumb !== null &&
          link.closest("li")?.getAttribute("data-repository-breadcrumb") === breadcrumb,
      );
      replacement?.focus();
    });
    observer.observe(container, { childList: true, subtree: true });
    function clearPointerFocus(event: PointerEvent) {
      if (event.target instanceof Node && focusedLink.current?.contains(event.target) !== true)
        focusedLink.current = null;
    }
    document.addEventListener("pointerdown", clearPointerFocus, true);
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", clearPointerFocus, true);
    };
  }, []);

  return (
    <div
      ref={frame}
      onFocusCapture={(event) => {
        focusedLink.current =
          event.target instanceof HTMLAnchorElement &&
          event.target.closest('nav[aria-label="パンくず"]') !== null
            ? event.target
            : null;
      }}
      onBlurCapture={(event) => {
        // A removed node has no new focus target. A deliberate move to a live control does.
        if (event.relatedTarget !== null && event.relatedTarget !== document.body)
          focusedLink.current = null;
      }}
    >
      {children}
    </div>
  );
}
