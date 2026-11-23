"use client";

import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { Fragment } from "react";
import { SEARCH_PATH } from "@/lib/search";

export function SearchQueryKey({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return pathname === SEARCH_PATH ? <QueryKey>{children}</QueryKey> : children;
}

function QueryKey({ children }: { children: ReactNode }) {
  const params = useSearchParams();
  // Reset the router subtree without resetting the surrounding results boundary.
  return <Fragment key={params.toString()}>{children}</Fragment>;
}
