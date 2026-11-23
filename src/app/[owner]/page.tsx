import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BreakableText } from "@/components/breakable-text";
import { HomeLink } from "@/components/home-link";
import { ContentStack } from "@/components/layout-composition";
import { OwnerPanel } from "@/components/owner-panel";
import { RepositoryResults } from "@/components/repository-results";
import { RequestFailure } from "@/components/request-failure";
import { ResultsArrivalFocus } from "@/components/results-arrival-focus";
import { SearchLoading } from "@/components/search-loading";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import type { OwnerQuery } from "@/lib/owner";
import { buildOwnerHref, parseOwnerParams } from "@/lib/owner";
import { searchOwnerRepositories } from "@/lib/repository-data";

type OwnerPageProps = PageProps<"/[owner]">;

export async function generateMetadata({ params }: OwnerPageProps): Promise<Metadata> {
  const { owner } = await params;
  return parseOwnerParams(owner, {}) === null
    ? { title: "ownerが見つかりません | GitHub Repo Search", robots: { index: false } }
    : { title: `${owner}のリポジトリ | GitHub Repo Search` };
}

export default function OwnerPage({ params, searchParams }: OwnerPageProps) {
  return (
    <main id="main-content">
      <Suspense fallback={null}>
        <OwnerRoute params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function OwnerRoute({ params, searchParams }: OwnerPageProps) {
  const [{ owner }, context] = await Promise.all([params, searchParams]);
  const search = parseOwnerParams(owner, context);
  if (search === null) notFound();
  return (
    <ContentStack>
      <Breadcrumb aria-label="パンくず">
        <BreadcrumbList>
          <BreadcrumbItem>
            <HomeLink>トップページ</HomeLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <span aria-current="page">
              <BreakableText>{search.owner}</BreakableText>
            </span>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <OwnerPanel owner={search.owner} sort={search.sort} page={search.page}>
        <Suspense fallback={<SearchLoading />}>
          <OwnerResults search={search} />
        </Suspense>
      </OwnerPanel>
    </ContentStack>
  );
}

async function OwnerResults({ search }: { search: OwnerQuery }) {
  await io();
  const result = await searchOwnerRepositories(search);
  return (
    <ResultsArrivalFocus destination={buildOwnerHref(search)}>
      {result.kind === "failure" ? (
        <RequestFailure failure={result} scope="owner" />
      ) : (
        <RepositoryResults search={search} result={result} />
      )}
    </ResultsArrivalFocus>
  );
}
