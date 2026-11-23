"use client";

import { SearchIcon, XIcon } from "lucide-react";
import Form from "next/form";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { FormEvent, KeyboardEvent, ReactNode } from "react";
import {
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import type { SearchQuery, Sort } from "@/lib/search";
import { buildSearchHref, parseListParams, SEARCH_PATH } from "@/lib/search";
import { ContentStack, SearchControls, SearchSurface } from "./layout-composition";
import { SearchLoading } from "./search-loading";
import { SearchNavigationContext } from "./search-navigation-context";
import { SEARCH_RESET_EVENT } from "./search-reset-event";

export function SearchPanel({ children }: { children: ReactNode }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  const suppressCompositionSubmit = useRef(false);
  const [draft, setDraft] = useState("");
  const [active, setActive] = useState(false);
  const source = useRef<SearchQuery>({ query: "", sort: "best-match", page: 1 });
  const edited = useRef(false);
  const [cleared, setCleared] = useState(false);
  const [hasRows, setHasRows] = useState(false);
  const [selectedSort, setSelectedSort] = useState<Sort>("best-match");
  const [routerPending, startTransition] = useTransition();

  useEffect(() => {
    function restoreHistory() {
      const params = new URLSearchParams(
        window.location.pathname === SEARCH_PATH ? window.location.search : "",
      );
      const restoredQuery = params.get("q") ?? "";
      setDraft(restoredQuery);
      setActive(restoredQuery.trim().length > 0);
      setSelectedSort(parseListParams({ sort: params.get("sort") ?? undefined }).sort);
      edited.current = false;
      setCleared(false);
    }
    function resetSearch() {
      setDraft("");
      setActive(false);
      setSelectedSort("best-match");
      edited.current = false;
      setCleared(true);
      setHasRows(false);
    }
    // Activity pauses this subscription while hidden; restore missed history on reconnect.
    if (!edited.current) restoreHistory();
    window.addEventListener("popstate", restoreHistory);
    window.addEventListener(SEARCH_RESET_EVENT, resetSearch);
    return () => {
      // A hidden panel restores the confirmed URL when Activity reconnects it.
      edited.current = false;
      window.removeEventListener("popstate", restoreHistory);
      window.removeEventListener(SEARCH_RESET_EVENT, resetSearch);
    };
  }, []);

  const synchronizeUrl = useCallback((query: string, sort: Sort, page: number) => {
    if (sort !== source.current.sort || page !== source.current.page) {
      setSelectedSort(sort);
    }
    if (query !== source.current.query) {
      setCleared(false);
      setActive(query.trim().length > 0);
      if (!edited.current) setDraft(query);
    }
    source.current = { query, sort, page };
  }, []);

  function changeSort(confirmedQuery: string, nextSort: Sort) {
    setHasRows(hasVisibleRows(input.current?.form ?? null));
    setSelectedSort(nextSort);
    startTransition(() => {
      router.push(buildSearchHref({ query: confirmedQuery, sort: nextSort, page: 1 }), {
        scroll: false,
      });
    });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    if (composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
      event.preventDefault();
      suppressCompositionSubmit.current = true;
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (composing.current || suppressCompositionSubmit.current) {
      event.preventDefault();
      return;
    }
    setHasRows(hasVisibleRows(event.currentTarget));
    const hasQuery = draft.trim().length > 0;
    setActive(hasQuery);
    edited.current = false;
    setCleared(!hasQuery);
  }

  function clearSearch() {
    setDraft("");
    setActive(false);
    edited.current = false;
    setCleared(true);
    input.current?.focus();
    const params = new URLSearchParams();
    if (selectedSort !== "best-match") params.set("sort", selectedSort);
    startTransition(() => {
      router.push(params.size === 0 ? SEARCH_PATH : `${SEARCH_PATH}?${params.toString()}`, {
        scroll: false,
      });
    });
  }

  return (
    <SearchNavigationContext value={{ selectedSort, pending: routerPending, changeSort }}>
      <Suspense fallback={null}>
        <SearchUrlSync synchronize={synchronizeUrl} />
      </Suspense>
      <SearchSurface active={active}>
        <Form action={SEARCH_PATH} role="search" onSubmit={handleSubmit} scroll={false}>
          <SearchControls>
            <InputGroup>
              <InputGroupInput
                ref={input}
                id="repository-query"
                name="q"
                type="text"
                role="searchbox"
                enterKeyHint="search"
                aria-label="検索キーワード"
                maxLength={256}
                placeholder="リポジトリを検索…"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value);
                  edited.current = true;
                }}
                onCompositionStart={() => {
                  composing.current = true;
                }}
                onCompositionEnd={() => {
                  composing.current = false;
                }}
                onKeyDown={handleKeyDown}
                onKeyUp={() => {
                  suppressCompositionSubmit.current = false;
                }}
              />
              <InputGroupAddon align="inline-start">
                <SearchIcon aria-hidden="true" />
              </InputGroupAddon>
              {draft.length > 0 && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton onClick={clearSearch} aria-label="検索語を消す">
                    <XIcon aria-hidden="true" />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>
            <Button
              type="submit"
              variant="secondary"
              onClick={() => {
                suppressCompositionSubmit.current = false;
              }}
            >
              検索
            </Button>
          </SearchControls>
          <input name="sort" type="hidden" value={selectedSort} />
          <SearchContent hasRows={hasRows} cleared={cleared}>
            {children}
          </SearchContent>
        </Form>
      </SearchSurface>
    </SearchNavigationContext>
  );
}

// Activity retains hidden rows; only rows with layout boxes can preserve visible results.
function hasVisibleRows(form: HTMLFormElement | null) {
  return Array.from(form?.querySelectorAll("[data-repository-row]") ?? []).some(
    (row) => row.getClientRects().length > 0,
  );
}

function SearchContent({
  hasRows,
  cleared,
  children,
}: {
  hasRows: boolean;
  cleared: boolean;
  children: ReactNode;
}) {
  const { pending: formPending } = useFormStatus();
  const navigation = useContext(SearchNavigationContext);
  const pending = formPending || (navigation?.pending ?? false);
  if (cleared) return null;
  if (pending && !hasRows) return <SearchLoading />;
  return <ContentStack>{children}</ContentStack>;
}

// Only this observer needs URL data; the persistent form can be prerendered.
function SearchUrlSync({
  synchronize,
}: {
  synchronize: (query: string, sort: Sort, page: number) => void;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const query = pathname === SEARCH_PATH ? (params.get("q") ?? "") : "";
  const { sort, page } = parseListParams({
    sort: pathname === SEARCH_PATH ? (params.get("sort") ?? undefined) : undefined,
    page: pathname === SEARCH_PATH ? (params.get("page") ?? undefined) : undefined,
  });
  useEffect(() => synchronize(query, sort, page), [query, sort, page, synchronize]);
  return null;
}
