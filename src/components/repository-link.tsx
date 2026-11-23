"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { useKeyboardNavigation } from "./keyboard-navigation";

export function RepositoryLink({
  children,
  ...props
}: {
  href: { pathname: `/${string}/${string}`; search: string };
} & Omit<ComponentProps<typeof Link>, "href">) {
  const navigation = useKeyboardNavigation("repository");
  return (
    <Link {...props} {...navigation}>
      {children}
    </Link>
  );
}
