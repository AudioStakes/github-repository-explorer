import { Suspense } from "react";
import { SearchLoading } from "@/components/search-loading";
import { SearchPanel } from "@/components/search-panel";
import { SearchQueryKey } from "@/components/search-query-key";

export default function Layout({ children }: LayoutProps<"/">) {
  return (
    <main id="main-content">
      <SearchPanel>
        <Suspense fallback={<SearchLoading />}>
          <SearchQueryKey>{children}</SearchQueryKey>
        </Suspense>
      </SearchPanel>
    </main>
  );
}
