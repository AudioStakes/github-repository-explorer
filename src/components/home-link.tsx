"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { BreadcrumbLink } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { SEARCH_RESET_EVENT } from "./search-reset-event";

export function HomeLink({ children, brand = false }: { children: ReactNode; brand?: boolean }) {
  const link = (
    <Link
      href="/"
      onNavigate={() => {
        window.dispatchEvent(new Event(SEARCH_RESET_EVENT));
      }}
    >
      {children}
    </Link>
  );
  return brand ? (
    <Button
      variant="link"
      className="h-auto px-0 text-xl font-semibold hover:no-underline sm:text-2xl"
      asChild
    >
      {link}
    </Button>
  ) : (
    <BreadcrumbLink asChild>{link}</BreadcrumbLink>
  );
}
