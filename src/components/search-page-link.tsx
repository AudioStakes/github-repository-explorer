"use client";

import Link, { useLinkStatus } from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useKeyboardNavigation } from "./keyboard-navigation";

export function SearchPageLink({
  href,
  children,
  size = "default",
  label,
}: {
  href: string;
  children: ReactNode;
  size?: "default" | "icon";
  label?: string;
}) {
  const [pathname = "/", search = ""] = href.split("?");
  const navigation = useKeyboardNavigation("results");
  return (
    <Button variant="outline" size={size} asChild>
      <Link
        href={{ pathname, search: search.length > 0 ? `?${search}` : "" }}
        aria-label={label}
        {...navigation}
      >
        <PageContent>{children}</PageContent>
      </Link>
    </Button>
  );
}

function PageContent({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  return (
    <>
      {pending ? <Spinner aria-hidden="true" /> : children}
      <span role="status" className="sr-only">
        {pending ? "更新中…" : ""}
      </span>
    </>
  );
}
