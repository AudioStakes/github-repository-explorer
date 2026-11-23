import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Pagination, PaginationContent, PaginationItem } from "@/components/ui/pagination";
import type { OwnerQuery } from "@/lib/owner";
import { buildOwnerHref } from "@/lib/owner";
import type { SearchQuery } from "@/lib/search";
import { buildSearchHref, searchPageCount } from "@/lib/search";
import { SearchPageLink } from "./search-page-link";

export function SearchPagination({
  search,
  total,
}: {
  search: SearchQuery | OwnerQuery;
  total: number;
}) {
  const pages = searchPageCount(total);
  function pageHref(page: number) {
    return "owner" in search
      ? buildOwnerHref({ ...search, page })
      : buildSearchHref({ ...search, page });
  }
  if (pages < 2) return null;
  return (
    <Pagination aria-label="ページ送り">
      <PaginationContent>
        <PaginationItem>
          {search.page > 1 ? (
            <SearchPageLink href={pageHref(search.page - 1)} size="icon" label="前のページ">
              <ChevronLeftIcon aria-hidden="true" />
            </SearchPageLink>
          ) : (
            <Button variant="outline" size="icon" aria-label="前のページ" disabled>
              <ChevronLeftIcon aria-hidden="true" />
            </Button>
          )}
        </PaginationItem>
        <PaginationItem>
          <span aria-current="page">
            {search.page} / {pages} ページ
          </span>
        </PaginationItem>
        <PaginationItem>
          {search.page < pages ? (
            <SearchPageLink href={pageHref(search.page + 1)} size="icon" label="次のページ">
              <ChevronRightIcon aria-hidden="true" />
            </SearchPageLink>
          ) : (
            <Button variant="outline" size="icon" aria-label="次のページ" disabled>
              <ChevronRightIcon aria-hidden="true" />
            </Button>
          )}
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
