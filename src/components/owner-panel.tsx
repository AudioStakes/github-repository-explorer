"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useContext, useEffect, useRef, useState, useTransition } from "react";
import { buildOwnerHref, parseOwnerParams } from "@/lib/owner";
import type { Sort } from "@/lib/search";
import { ContentStack } from "./layout-composition";
import { SearchLoading } from "./search-loading";
import { SearchNavigationContext } from "./search-navigation-context";

export function OwnerPanel({
  owner,
  sort,
  page,
  children,
}: {
  owner: string;
  sort: Sort;
  page: number;
  children: ReactNode;
}) {
  const router = useRouter();
  const content = useRef<HTMLDivElement>(null);
  const [hasRows, setHasRows] = useState(false);
  const [selectedSort, setSelectedSort] = useState(sort);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    function restoreHistory() {
      const params = new URLSearchParams(window.location.search);
      const restored = parseOwnerParams(owner, { sort: params.get("sort") ?? undefined });
      if (restored !== null) setSelectedSort(restored.sort);
    }
    // Activity pauses this subscription while hidden; restore missed history on reconnect.
    restoreHistory();
    window.addEventListener("popstate", restoreHistory);
    return () => {
      window.removeEventListener("popstate", restoreHistory);
    };
  }, [owner, sort, page]);

  function changeSort(confirmedOwner: string, nextSort: Sort) {
    setHasRows((content.current?.querySelector("[data-repository-row]") ?? null) !== null);
    setSelectedSort(nextSort);
    startTransition(() => {
      router.push(buildOwnerHref({ owner: confirmedOwner, sort: nextSort, page: 1 }), {
        scroll: false,
      });
    });
  }
  return (
    <SearchNavigationContext value={{ selectedSort, pending, changeSort }}>
      <div ref={content}>
        <OwnerContent hasRows={hasRows}>{children}</OwnerContent>
      </div>
    </SearchNavigationContext>
  );
}

function OwnerContent({ children, hasRows }: { children: ReactNode; hasRows: boolean }) {
  const navigation = useContext(SearchNavigationContext);
  if (navigation?.pending === true && !hasRows) return <SearchLoading />;
  return <ContentStack>{children}</ContentStack>;
}
