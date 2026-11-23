import { z } from "zod";
import { buildOwnerHref, ownerSchema, parseOwnerParams } from "./owner";
import type { RepositoryDTO } from "./repository-dto";
import type { RequestFailure, SearchFailureReason } from "./search";
import { buildSearchHref, parseSearchParams } from "./search";

const segmentSchema = z
  .string()
  .min(1)
  .refine(
    (value) =>
      value !== "." && value !== ".." && !new RegExp(String.raw`[/\\\p{Cc}]`, "u").test(value),
  );
const targetSchema = z.object({ owner: ownerSchema, repo: segmentSchema });

export type RepositoryTarget = z.infer<typeof targetSchema>;
export type RepositoryFailureReason = SearchFailureReason | "not-found" | "invalid-target";
export type RepositoryResult =
  | {
      kind: "success";
      repository: RepositoryDTO;
    }
  | RequestFailure<RepositoryFailureReason>;

export function parseRepositoryTarget(owner: string, repo: string): RepositoryTarget | null {
  const parsed = targetSchema.safeParse({ owner, repo });
  return parsed.success ? parsed.data : null;
}

export function parseRecoveryContext(
  params: Record<string, string | string[] | undefined>,
  owner: string,
): string {
  const rawFrom = params["from"];
  const from = Array.isArray(rawFrom) ? rawFrom[0] : rawFrom;
  if (from === "owner") {
    const parsed = parseOwnerParams(owner, params);
    return parsed === null ? "/" : buildOwnerHref(parsed);
  }
  if (from !== undefined) return "/";
  const parsed = parseSearchParams(params);
  return parsed.kind === "search" ? buildSearchHref(parsed) : "/";
}
