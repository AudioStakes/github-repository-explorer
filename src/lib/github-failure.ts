import "server-only";
import { classifyFailure, readFailureStatus } from "./github-failure-policy";
import type { RepositoryFailureReason } from "./repository";
import type { FailureMetadata, RequestFailure } from "./search";

export function githubFailure<Reason extends RepositoryFailureReason>(
  reason: Reason,
  status?: number,
  operation: "search" | "detail" = "search",
  metadata: FailureMetadata = {},
): RequestFailure<Reason> {
  console.error(JSON.stringify({ event: "github-request-failed", operation, reason, status }));
  return { kind: "failure", reason, ...metadata };
}

export function classifyRequestFailure(
  error: unknown,
  signal: AbortSignal,
  operation: "search",
): RequestFailure;
export function classifyRequestFailure(
  error: unknown,
  signal: AbortSignal,
  operation: "detail",
): RequestFailure<RepositoryFailureReason>;
export function classifyRequestFailure(
  error: unknown,
  signal: AbortSignal,
  operation: "search" | "detail",
): RequestFailure<RepositoryFailureReason> {
  const now = Date.now();
  const result =
    operation === "search"
      ? classifyFailure(error, signal.aborted, now, "search")
      : classifyFailure(error, signal.aborted, now, "detail");
  const status = signal.aborted ? undefined : readFailureStatus(error);
  return githubFailure(result.reason, status, operation, result);
}
