import "server-only";
import { Octokit } from "@octokit/rest";
import { z } from "zod";
import { readServerConfig } from "./env";
import { classifyRequestFailure, githubFailure as failure } from "./github-failure";
import type { OwnerQuery } from "./owner";
import { ownerSchema } from "./owner";
import type { RepositoryResult, RepositoryTarget } from "./repository";
import { parseRepositoryTarget } from "./repository";
import type { RepositoryDTO } from "./repository-dto";
import type { SearchQuery, SearchResult, Sort } from "./search";

const ownerResponseSchema = z.object({
  login: z.string().min(1),
  avatar_url: z
    .url({ protocol: /^https$/u, hostname: /^avatars\.githubusercontent\.com$/u })
    .regex(/^https:\/\/avatars\.githubusercontent\.com\/(?:u|in)\//u),
});
const listCountSchema = z.number().int().nonnegative().nullable().catch(null);
const repositoryTimestampSchema = z.iso.datetime({ offset: true });
const listTimestampSchema = repositoryTimestampSchema.nullable().catch(null);
const searchResponseSchema = z.object({
  total_count: z.number().int().nonnegative(),
  incomplete_results: z.boolean(),
  items: z.array(
    z.looseObject({
      id: z.number().int().positive(),
      name: z.string().min(1),
      full_name: z.string().min(1),
      private: z.boolean(),
      owner: ownerResponseSchema.nullable(),
      stargazers_count: listCountSchema,
      forks_count: listCountSchema,
    }),
  ),
});
const commonRepositoryResponseSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  full_name: z.string().min(1),
  private: z.boolean(),
  owner: ownerResponseSchema,
  language: z.string().nullable(),
  pushed_at: repositoryTimestampSchema,
  description: z.string().nullable(),
  stargazers_count: z.number().int().nonnegative(),
  forks_count: z.number().int().nonnegative(),
  open_issues_count: z.number().int().nonnegative(),
});
const repositoryResponseSchema = commonRepositoryResponseSchema.extend({
  subscribers_count: z.number().int().nonnegative(),
});
const sorting: Record<Sort, { sort?: "stars" | "forks" | "updated"; order?: "asc" | "desc" }> = {
  "best-match": {},
  "stars-desc": { sort: "stars", order: "desc" },
  "stars-asc": { sort: "stars", order: "asc" },
  "forks-desc": { sort: "forks", order: "desc" },
  "forks-asc": { sort: "forks", order: "asc" },
  "updated-desc": { sort: "updated", order: "desc" },
  "updated-asc": { sort: "updated", order: "asc" },
};

function createClient(token: string | undefined) {
  return new Octokit({
    ...(token === undefined ? {} : { auth: token }),
    // SDK request logs include raw search URLs; emit only the safe diagnosis below.
    log: {
      debug: () => undefined,
      info: () => undefined,
      warn: () => undefined,
      error: () => undefined,
    },
    request: {
      fetch: (input: RequestInfo | URL, init?: RequestInit) =>
        fetch(input, { ...init, cache: "no-store" }),
    },
  });
}

export async function searchRepositories(
  query: SearchQuery,
  onRepositories?: (repositories: readonly RepositoryDTO[]) => void,
): Promise<SearchResult> {
  const config = readServerConfig();
  if (!config.success) return failure("configuration");

  const signal = AbortSignal.timeout(10_000);
  const octokit = createClient(config.data.token);

  let response: Awaited<ReturnType<typeof octokit.rest.search.repos>>;
  try {
    response = await octokit.rest.search.repos({
      // URI-template encoding preserves literal '+'; the SDK's remaining-q encoder does not.
      url: "/search/repositories{?q}",
      q: `${query.query} is:public`,
      ...sorting[query.sort],
      page: query.page,
      per_page: 20,
      headers: { "X-GitHub-Api-Version": "2026-03-10" },
      request: { signal },
    });
  } catch (error: unknown) {
    return classifyRequestFailure(error, signal, "search");
  }
  if (signal.aborted) return failure("timeout", undefined, "search");
  const parsed = searchResponseSchema.safeParse(response.data);
  if (!parsed.success || parsed.data.items.some((repository) => repository.private)) {
    return failure("invalid-response");
  }
  onRepositories?.(
    parsed.data.items.flatMap((item) => {
      const candidate = commonRepositoryResponseSchema.safeParse(item);
      if (!candidate.success) return [];
      const repository = candidate.data;
      if (
        parseRepositoryTarget(repository.owner.login, repository.name) === null ||
        repository.full_name.toLowerCase() !==
          `${repository.owner.login}/${repository.name}`.toLowerCase()
      )
        return [];
      return [
        {
          id: repository.id,
          name: repository.name,
          fullName: repository.full_name,
          owner: { login: repository.owner.login, avatarUrl: repository.owner.avatar_url },
          language: repository.language,
          pushedAt: repository.pushed_at,
          description: repository.description,
          stars: repository.stargazers_count,
          forks: repository.forks_count,
          openIssues: repository.open_issues_count,
          watchers: null,
        },
      ];
    }),
  );
  return {
    kind: "success",
    total: parsed.data.total_count,
    incomplete: parsed.data.incomplete_results,
    repositories: parsed.data.items.map((repository) => ({
      id: repository.id,
      name: repository.name,
      fullName: repository.full_name,
      stars: repository.stargazers_count,
      forks: repository.forks_count,
      pushedAt: listTimestampSchema.parse(repository["pushed_at"]),
      owner:
        repository.owner === null
          ? null
          : { login: repository.owner.login, avatarUrl: repository.owner.avatar_url },
    })),
  };
}

export async function getRepository(target: RepositoryTarget): Promise<RepositoryResult> {
  if (parseRepositoryTarget(target.owner, target.repo) === null)
    return failure("invalid-target", undefined, "detail");
  const config = readServerConfig();
  if (!config.success) return failure("configuration", undefined, "detail");
  const signal = AbortSignal.timeout(10_000);
  const octokit = createClient(config.data.token);
  let response: Awaited<ReturnType<typeof octokit.rest.repos.get>>;
  try {
    response = await octokit.rest.repos.get({
      owner: target.owner,
      repo: target.repo,
      headers: { "X-GitHub-Api-Version": "2026-03-10" },
      request: { signal },
    });
  } catch (error: unknown) {
    return classifyRequestFailure(error, signal, "detail");
  }
  if (signal.aborted) return failure("timeout", undefined, "detail");
  const parsed = repositoryResponseSchema.safeParse(response.data);
  if (!parsed.success) return failure("invalid-response", undefined, "detail");
  if (parsed.data.private) return failure("not-found", undefined, "detail");
  const repository = parsed.data;
  const finalURL = URL.canParse(response.url) ? new URL(response.url) : null;
  const canonicalPath = `/repos/${encodeURIComponent(repository.owner.login)}/${encodeURIComponent(repository.name)}`;
  const responseMatchesURL =
    finalURL !== null &&
    finalURL.origin === "https://api.github.com" &&
    (finalURL.pathname.toLowerCase() === canonicalPath.toLowerCase() ||
      finalURL.pathname === `/repositories/${repository.id}`);
  if (
    !responseMatchesURL ||
    parseRepositoryTarget(repository.owner.login, repository.name) === null ||
    repository.full_name.toLowerCase() !==
      `${repository.owner.login}/${repository.name}`.toLowerCase()
  )
    return failure("invalid-response", undefined, "detail");
  return {
    kind: "success",
    repository: {
      id: repository.id,
      name: repository.name,
      fullName: repository.full_name,
      owner: { login: repository.owner.login, avatarUrl: repository.owner.avatar_url },
      language: repository.language,
      pushedAt: repository.pushed_at,
      description: repository.description,
      stars: repository.stargazers_count,
      watchers: repository.subscribers_count,
      forks: repository.forks_count,
      openIssues: repository.open_issues_count,
    },
  };
}

export async function searchOwnerRepositories(
  query: OwnerQuery,
  onRepositories?: (repositories: readonly RepositoryDTO[]) => void,
): Promise<SearchResult> {
  const owner = ownerSchema.safeParse(query.owner);
  if (!owner.success) return failure("invalid-query");
  return searchRepositories(
    { query: `user:${owner.data} fork:true`, sort: query.sort, page: query.page },
    onRepositories,
  );
}
