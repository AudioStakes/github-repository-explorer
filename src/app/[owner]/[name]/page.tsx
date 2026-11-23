import type { Metadata } from "next";
import { io } from "next/cache";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { BreakableText } from "@/components/breakable-text";
import { HomeLink } from "@/components/home-link";
import {
  ContentStack,
  RepositoryMetadata,
  RepositoryMetrics,
} from "@/components/layout-composition";
import { RepositoryBackLink } from "@/components/repository-back-link";
import { RepositoryDetailFocus } from "@/components/repository-detail-focus";
import { RepositoryDetailFrame } from "@/components/repository-detail-frame";
import { RepositoryLoading } from "@/components/repository-loading";
import { RepositoryTime } from "@/components/repository-time";
import { RepositoryUpdatedTime } from "@/components/repository-updated-time";
import { RequestFailure } from "@/components/request-failure";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Item } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import { buildOwnerHref } from "@/lib/owner";
import type { RepositoryResult, RepositoryTarget } from "@/lib/repository";
import { parseRecoveryContext, parseRepositoryTarget } from "@/lib/repository";
import { openRepositorySession } from "@/lib/repository-data";
import type { RepositoryDTO } from "@/lib/repository-dto";
import type { Sort } from "@/lib/search";
import { parseListParams } from "@/lib/search";

type RepositoryPageProps = PageProps<"/[owner]/[name]">;

const readRepository = cache(async (owner: string, repo: string) => {
  await io();
  return openRepositorySession({ owner, repo });
});

export async function generateMetadata({ params }: RepositoryPageProps): Promise<Metadata> {
  const { owner, name } = await params;
  const target = parseRepositoryTarget(owner, name);
  if (target === null)
    return { title: "リポジトリが見つかりません | GitHub Repo Search", robots: { index: false } };
  const { snapshot, detailPromise } = await readRepository(target.owner, target.repo);
  const result = await detailPromise;
  if (result.kind === "success")
    return { title: `${result.repository.fullName} | GitHub Repo Search` };
  if (snapshot !== null && result.reason !== "not-found" && result.reason !== "invalid-target")
    return { title: `${snapshot.fullName} | GitHub Repo Search` };
  return { title: "リポジトリを表示できません | GitHub Repo Search", robots: { index: false } };
}

export default function RepositoryPage({ params, searchParams }: RepositoryPageProps) {
  return (
    <main id="main-content" tabIndex={-1}>
      <Suspense fallback={null}>
        <RepositoryRoute params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function RepositoryRoute({ params, searchParams }: RepositoryPageProps) {
  const [{ owner, name }, context] = await Promise.all([params, searchParams]);
  const target = parseRepositoryTarget(owner, name);
  if (target === null) notFound();
  const recoveryHref = parseRecoveryContext(context, owner);
  return (
    <Suspense fallback={<RepositoryLoading recoveryHref={recoveryHref} />}>
      <RepositoryDetailFocus>
        <RepositorySession
          target={target}
          recoveryHref={recoveryHref}
          sort={parseListParams(context).sort}
        />
      </RepositoryDetailFocus>
    </Suspense>
  );
}

async function RepositorySession({
  target,
  recoveryHref,
  sort,
}: {
  target: RepositoryTarget;
  recoveryHref: string;
  sort: Sort;
}) {
  const { snapshot, detailPromise } = await readRepository(target.owner, target.repo);
  if (snapshot !== null && snapshot.watchers !== null)
    return <RepositoryCard repository={snapshot} sort={sort} failure={null} />;
  return (
    <Suspense
      fallback={
        snapshot === null ? (
          <RepositoryLoading recoveryHref={recoveryHref} />
        ) : (
          <>
            <title>{`${snapshot.fullName} | GitHub Repo Search`}</title>
            <RepositoryCard repository={snapshot} sort={sort} failure={null} />
          </>
        )
      }
    >
      <RepositoryDetail
        detailPromise={detailPromise}
        snapshot={snapshot}
        recoveryHref={recoveryHref}
        sort={sort}
      />
    </Suspense>
  );
}

async function RepositoryDetail({
  detailPromise,
  snapshot,
  recoveryHref,
  sort,
}: {
  detailPromise: Promise<RepositoryResult>;
  snapshot: RepositoryDTO | null;
  recoveryHref: string;
  sort: Sort;
}) {
  const result = await detailPromise;
  if (result.kind === "failure") {
    if (result.reason === "not-found" || result.reason === "invalid-target") notFound();
    if (snapshot !== null)
      return <RepositoryCard repository={snapshot} sort={sort} failure={result} />;
    return (
      <ContentStack>
        <RepositoryBackLink href={recoveryHref} />
        <RequestFailure failure={result} scope="detail" />
      </ContentStack>
    );
  }
  return <RepositoryCard repository={result.repository} sort={sort} failure={null} />;
}

function RepositoryCard({
  repository,
  sort,
  failure,
}: {
  repository: RepositoryDTO;
  sort: Sort;
  failure: Extract<RepositoryResult, { kind: "failure" }> | null;
}) {
  const description = repository.description?.trim() ?? "";
  const metrics = [
    { label: "Star", value: repository.stars },
    { label: "Watcher", value: repository.watchers },
    { label: "Fork", value: repository.forks },
    { label: "Open issues（PRを含む）", value: repository.openIssues },
  ] as const;
  return (
    <RepositoryDetailFrame
      key={repository.id}
      complete={repository.watchers !== null}
      needsRetry={failure !== null}
      rateLimitWaitUnknown={
        failure?.reason === "rate-limit" && failure.retryAfterSeconds === undefined
      }
      {...(failure?.retryAfterSeconds === undefined
        ? {}
        : { retryAfterSeconds: failure.retryAfterSeconds })}
      {...(failure?.retryAt === undefined ? {} : { retryAt: failure.retryAt })}
    >
      <Breadcrumb aria-label="パンくず">
        <BreadcrumbList>
          <BreadcrumbItem data-repository-breadcrumb="home">
            <HomeLink>トップページ</HomeLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem data-repository-breadcrumb="owner">
            <BreadcrumbLink asChild>
              <Link href={buildOwnerHref({ owner: repository.owner.login, sort, page: 1 })}>
                <BreakableText>{repository.owner.login}</BreakableText>
              </Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <span aria-current="page">
              <BreakableText>{repository.name}</BreakableText>
            </span>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <RepositoryTime>
        <article aria-labelledby="repository-name">
          <Card variant="plain">
            <CardHeader>
              <Avatar size="lg">
                <AvatarImage asChild src={repository.owner.avatarUrl}>
                  <Image
                    src={repository.owner.avatarUrl}
                    width={72}
                    height={72}
                    alt={`${repository.owner.login}のアバター`}
                  />
                </AvatarImage>
                <AvatarFallback>{repository.owner.login.slice(0, 1)}</AvatarFallback>
              </Avatar>
              <CardTitle>
                <h1 id="repository-name" tabIndex={-1}>
                  <BreakableText>{repository.name}</BreakableText>
                </h1>
              </CardTitle>
              <CardDescription>
                <RepositoryMetadata>
                  <span data-repository-header-metadata>
                    <span data-repository-language>{repository.language ?? "情報なし"}</span>{" "}
                    <RepositoryUpdatedTime value={repository.pushedAt} />
                  </span>
                </RepositoryMetadata>
              </CardDescription>
            </CardHeader>
            <ContentStack asChild>
              <CardContent>
                {description.length > 0 && (
                  <p data-repository-description>
                    <BreakableText>{description}</BreakableText>
                  </p>
                )}
                <RepositoryMetrics>
                  <dl>
                    {metrics.map((metric) => (
                      <Item key={metric.label}>
                        <dt>{metric.label}</dt>
                        <dd
                          aria-busy={metric.value === null && failure === null}
                          data-value-state={metric.value === null ? "unavailable" : "available"}
                        >
                          {metric.value !== null ? (
                            metric.value.toLocaleString("ja-JP")
                          ) : failure !== null ? (
                            "取得できませんでした"
                          ) : (
                            <Spinner aria-label="Watcher数を読み込んでいます" />
                          )}
                        </dd>
                      </Item>
                    ))}
                  </dl>
                </RepositoryMetrics>
              </CardContent>
            </ContentStack>
          </Card>
        </article>
      </RepositoryTime>
    </RepositoryDetailFrame>
  );
}
