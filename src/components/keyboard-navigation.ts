"use client";

import type Link from "next/link";
import type { ComponentProps, MouseEventHandler } from "react";
import { useRef } from "react";

type NavigationTarget = "repository" | "results";

let keyboardNavigation: {
  target: NavigationTarget;
  destination: string;
  source: HTMLAnchorElement;
  controller: AbortController;
} | null = null;

function clearKeyboardNavigation() {
  keyboardNavigation?.controller.abort();
  keyboardNavigation = null;
}

function rememberKeyboardNavigation(source: HTMLAnchorElement, target: NavigationTarget) {
  clearKeyboardNavigation();
  const destination = new URL(source.href);
  const controller = new AbortController();
  keyboardNavigation = {
    target,
    destination: destination.pathname + destination.search,
    source,
    controller,
  };
  const options = { once: true, signal: controller.signal };
  document.addEventListener("pointerdown", clearKeyboardNavigation, options);
  document.addEventListener("keydown", clearKeyboardNavigation, options);
  window.addEventListener("popstate", clearKeyboardNavigation, options);
  window.addEventListener("blur", clearKeyboardNavigation, options);
}

export function consumeKeyboardNavigation(target: NavigationTarget, destination: string) {
  const navigation = keyboardNavigation;
  if (
    navigation?.target !== target ||
    navigation.destination !== destination ||
    destination !== window.location.pathname + window.location.search
  )
    return null;
  clearKeyboardNavigation();
  return navigation.source;
}

export function useKeyboardNavigation(target: NavigationTarget) {
  const keyboardLink = useRef<HTMLAnchorElement | null>(null);
  const onClick: MouseEventHandler<HTMLAnchorElement> = (event) => {
    clearKeyboardNavigation();
    keyboardLink.current =
      event.detail === 0 && event.currentTarget === document.activeElement
        ? event.currentTarget
        : null;
  };
  const onNavigate: NonNullable<ComponentProps<typeof Link>["onNavigate"]> = () => {
    if (keyboardLink.current !== null) rememberKeyboardNavigation(keyboardLink.current, target);
  };
  return { onClick, onNavigate };
}
