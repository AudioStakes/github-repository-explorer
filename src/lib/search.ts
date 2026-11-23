import { z } from "zod";

const sortSchema = z.enum([
  "best-match",
  "stars-desc",
  "stars-asc",
  "forks-desc",
  "forks-asc",
  "updated-desc",
  "updated-asc",
]);
const querySchema = z
  .string()
  .trim()
  .refine((value) => value.length <= 256);
const pageSchema = z.number().int().min(1).max(50);

export type Sort = z.infer<typeof sortSchema>;
export type SearchQuery = { query: string; sort: Sort; page: number };
type RepositorySummary = {
  id: number;
  name: string;
  fullName: string;
  owner: { login: string; avatarUrl: string } | null;
  stars: number | null;
  forks: number | null;
  pushedAt: string | null;
};
export type SearchFailureReason =
  | "configuration"
  | "rate-limit"
  | "permission"
  | "invalid-query"
  | "unavailable"
  | "timeout"
  | "invalid-response";
export type FailureMetadata = {
  rateLimit?: "primary" | "secondary" | "unknown";
  retryAfterSeconds?: number;
  retryAt?: number;
};
export type RequestFailure<Reason extends string = SearchFailureReason> = {
  kind: "failure";
  reason: Reason;
} & FailureMetadata;
export type SearchResult =
  | {
      kind: "success";
      total: number;
      incomplete: boolean;
      repositories: readonly RepositorySummary[];
    }
  | RequestFailure;

type SearchParams = Record<string, string | string[] | undefined>;
type ParsedSearch =
  | { kind: "empty"; sort: Sort }
  | { kind: "invalid"; sort: Sort }
  | ({ kind: "search" } & SearchQuery);

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseListParams(params: SearchParams): { sort: Sort; page: number } {
  const parsedSort = sortSchema.safeParse(first(params["sort"]));
  const parsedPage = pageSchema.safeParse(Number(first(params["page"])));
  return {
    sort: parsedSort.success ? parsedSort.data : "best-match",
    page: parsedPage.success ? parsedPage.data : 1,
  };
}

export function parseSearchParams(params: SearchParams): ParsedSearch {
  const { sort, page } = parseListParams(params);
  const parsedQuery = querySchema.safeParse(first(params["q"]) ?? "");
  if (!parsedQuery.success) return { kind: "invalid", sort };
  if (parsedQuery.data.length === 0) return { kind: "empty", sort };

  return { kind: "search", query: parsedQuery.data, sort, page };
}

export const SEARCH_PATH = "/search";

export function buildSearchHref(query: SearchQuery): `${typeof SEARCH_PATH}?${string}` {
  const params = new URLSearchParams({ q: query.query });
  if (query.sort !== "best-match") params.set("sort", query.sort);
  if (query.page !== 1) params.set("page", String(query.page));
  return `${SEARCH_PATH}?${params.toString()}`;
}

export function searchPageCount(total: number): number {
  return Math.max(1, Math.min(50, Math.ceil(total / 20)));
}
