import Image from "next/image";
import { useId } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Item, ItemContent, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import type { OwnerQuery } from "@/lib/owner";
import { buildOwnerHref } from "@/lib/owner";
import { formatCompactCount } from "@/lib/repository-presentation";
import type { SearchQuery, SearchResult } from "@/lib/search";
import { buildSearchHref, searchPageCount } from "@/lib/search";
import { BreakableText } from "./breakable-text";
import { ContentStack, RepositoryMetadata, ResultsHeading } from "./layout-composition";
import { RepositoryLink } from "./repository-link";
import { RepositoryResultsContent } from "./repository-results-content";
import { RepositoryTime } from "./repository-time";
import { RepositoryUpdatedTime } from "./repository-updated-time";
import { RetrySearch } from "./retry-search";
import { SearchPageLink } from "./search-page-link";
import { SearchPagination } from "./search-pagination";
import { SearchSort } from "./search-sort";
import { searchSortLabels } from "./search-sort-labels";

type RepositoryResultsProps = {
  search: SearchQuery | OwnerQuery;
  result: Extract<SearchResult, { kind: "success" }>;
};

export function RepositoryResults({ search, result }: RepositoryResultsProps) {
  const resultsId = useId();
  const owner = "owner" in search ? search.owner : null;
  const target = "query" in search ? search.query : search.owner;
  const queryLabel = owner === null ? target : `${owner}のリポジトリ`;
  const hasRows = result.repositories.length > 0;
  const countNotes = [
    result.incomplete && "件数は未確定",
    result.total > 1000 && "先頭1,000件まで取得可能",
  ]
    .filter(Boolean)
    .join("・");
  const content = (
    <>
      {!hasRows ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>
              <h1>
                {result.incomplete
                  ? "検索結果を確定できませんでした"
                  : search.page > 1 || result.total > 0
                    ? "このページに表示できる結果がありません"
                    : "一致するリポジトリはありませんでした"}
              </h1>
            </EmptyTitle>
            <EmptyDescription>
              {result.incomplete
                ? "完全な検索結果を取得できていません。時間をおいて再試行してください。"
                : search.page > 1 || result.total > 0
                  ? "検索結果が更新されたか、表示できる範囲を超えている可能性があります。"
                  : owner === null
                    ? "別のキーワードに変えてみてください。"
                    : "トップページから別のリポジトリを検索してください。"}
            </EmptyDescription>
          </EmptyHeader>
          {(result.incomplete || search.page > 1 || result.total > 0) && (
            <EmptyContent>
              {result.incomplete || search.page === 1 ? (
                <RetrySearch />
              ) : (
                <SearchPageLink
                  href={
                    owner === null
                      ? buildSearchHref({ query: queryLabel, sort: search.sort, page: 1 })
                      : buildOwnerHref({ owner, sort: search.sort, page: 1 })
                  }
                >
                  最初のページへ戻る
                </SearchPageLink>
              )}
            </EmptyContent>
          )}
        </Empty>
      ) : (
        <RepositoryTime>
          <ItemGroup aria-label="リポジトリ一覧">
            {result.repositories.map((repository) => {
              const countsId = `${resultsId}-${repository.id}-counts`;
              const countsLabel = `Star ${repository.stars === null ? "情報なし" : repository.stars.toLocaleString("ja-JP")} Fork ${repository.forks === null ? "情報なし" : repository.forks.toLocaleString("ja-JP")}`;
              const params = new URLSearchParams(
                owner === null ? { q: queryLabel } : { from: "owner" },
              );
              if (search.sort !== "best-match") params.set("sort", search.sort);
              if (search.page !== 1) params.set("page", String(search.page));
              const row = (
                <>
                  {repository.owner !== null && (
                    <ItemMedia>
                      <Avatar aria-hidden="true">
                        <AvatarImage asChild src={repository.owner.avatarUrl}>
                          <Image src={repository.owner.avatarUrl} width={44} height={44} alt="" />
                        </AvatarImage>
                        <AvatarFallback>{repository.owner.login.slice(0, 1)}</AvatarFallback>
                      </Avatar>
                    </ItemMedia>
                  )}
                  <ItemContent>
                    <ItemTitle>
                      <BreakableText>{repository.fullName}</BreakableText>
                    </ItemTitle>
                    <RepositoryMetadata>
                      <p data-repository-metadata>
                        {(
                          [
                            { label: "Star", icon: "star", value: repository.stars },
                            { label: "Fork", icon: "fork", value: repository.forks },
                          ] as const
                        ).map((metric) => (
                          <span
                            key={metric.label}
                            title={`${metric.label} ${metric.value === null ? "情報なし" : metric.value.toLocaleString("ja-JP")}`}
                            data-repository-count={metric.icon}
                          >
                            {metric.label}{" "}
                            {metric.value === null ? "情報なし" : formatCompactCount(metric.value)}
                          </span>
                        ))}{" "}
                        <RepositoryUpdatedTime value={repository.pushedAt} />
                      </p>
                    </RepositoryMetadata>
                  </ItemContent>
                </>
              );
              return (
                <div key={repository.id} role="listitem" data-repository-row>
                  <span id={countsId} className="sr-only">
                    {countsLabel}
                  </span>
                  {repository.owner === null ? (
                    <Item variant="outline">{row}</Item>
                  ) : (
                    <Item variant="outline" asChild>
                      <RepositoryLink
                        aria-describedby={countsId}
                        title={countsLabel}
                        href={{
                          pathname: `/${encodeURIComponent(repository.owner.login)}/${encodeURIComponent(repository.name)}`,
                          search: `?${params.toString()}`,
                        }}
                      >
                        {row}
                      </RepositoryLink>
                    </Item>
                  )}
                </div>
              );
            })}
          </ItemGroup>
        </RepositoryTime>
      )}
    </>
  );
  return (
    <section aria-label="検索結果">
      <p role="status" className="sr-only">
        「{queryLabel}」の検索結果、{searchSortLabels[search.sort]}、{search.page}ページ、
        {result.incomplete
          ? "取得できた一部の結果です。検索結果は確定していません。"
          : `${result.total.toLocaleString("ja-JP")} 件。`}
      </p>
      {hasRows ? (
        <Card variant="plain">
          <CardHeader>
            <ResultsHeading sort={<SearchSort target={target} />}>
              <CardTitle variant="summary">
                <h1 data-repository-results-header>
                  「<BreakableText>{queryLabel}</BreakableText>」の検索結果（{search.page} /{" "}
                  {searchPageCount(result.total)} ページ）
                </h1>
              </CardTitle>
              <p>
                {!result.incomplete && "全"}
                {result.total.toLocaleString("ja-JP")} 件
                {countNotes.length > 0 && `（${countNotes}）`}
              </p>
            </ResultsHeading>
            {result.incomplete && (
              <Alert variant="notice" role="note">
                <AlertDescription>
                  検索結果をすべて取得できていないため、件数は未確定です。時間をおいて再読み込みしてください。
                </AlertDescription>
              </Alert>
            )}
          </CardHeader>
          <ContentStack asChild>
            <CardContent>
              <RepositoryResultsContent>{content}</RepositoryResultsContent>
            </CardContent>
          </ContentStack>
          {searchPageCount(result.total) > 1 && (
            <CardFooter>
              <SearchPagination search={search} total={result.total} />
            </CardFooter>
          )}
        </Card>
      ) : (
        content
      )}
    </section>
  );
}
