import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";

export function SearchLoading() {
  return (
    <>
      <p role="status" className="sr-only">
        検索中…
      </p>
      <section aria-label="検索結果" aria-busy>
        <Empty aria-hidden="true">
          <EmptyHeader>
            <EmptyMedia>
              <Spinner aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>検索中…</EmptyTitle>
          </EmptyHeader>
        </Empty>
      </section>
    </>
  );
}
