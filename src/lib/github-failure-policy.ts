import "server-only";
import { z } from "zod";
import type { RepositoryFailureReason } from "./repository";
import type { FailureMetadata, RequestFailure, SearchFailureReason } from "./search";

const errorStatusSchema = z.object({ status: z.number().int() });
const errorResponseSchema = z.object({
  response: z
    .object({
      headers: z.record(z.string(), z.unknown()).optional(),
      data: z.unknown().optional(),
    })
    .optional(),
});
const errorMessageSchema = z.object({ message: z.string() });

export function readFailureStatus(error: unknown): number | undefined {
  const parsed = errorStatusSchema.safeParse(error);
  return parsed.success ? parsed.data.status : undefined;
}

function integerHeader(value: string | undefined): number | undefined {
  if (value === undefined || !/^\d+$/u.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

function httpDate(value: string | undefined): number | undefined {
  if (value === undefined || !/^[A-Za-z]+,/u.test(value) || !value.endsWith("GMT"))
    return undefined;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function classifyFailure(
  error: unknown,
  aborted: boolean,
  now: number,
  operation: "search",
): RequestFailure;
export function classifyFailure(
  error: unknown,
  aborted: boolean,
  now: number,
  operation: "detail",
): RequestFailure<RepositoryFailureReason>;
export function classifyFailure(
  error: unknown,
  aborted: boolean,
  now: number,
  operation: "search" | "detail",
): RequestFailure<RepositoryFailureReason> {
  if (aborted) return { kind: "failure", reason: "timeout" };
  const status = readFailureStatus(error);
  // Network failures have a status in this SDK; other exceptions belong to the standard boundary.
  if (status === undefined) throw error;
  const parsedResponse = errorResponseSchema.safeParse(error);
  const response = parsedResponse.success ? parsedResponse.data.response : undefined;
  const headers = response?.headers ?? {};
  const header = (name: string): string | undefined => {
    const value = headers[name];
    return typeof value === "string" ? value.trim() : undefined;
  };
  const message = errorMessageSchema.safeParse(response?.data);
  const primary =
    (status === 403 || status === 429) && integerHeader(header("x-ratelimit-remaining")) === 0;
  const secondary =
    (status === 403 || status === 429) &&
    message.success &&
    /\bsecondary rate\b/iu.test(message.data.message);
  const serverDate = httpDate(header("date")) ?? now;
  const retryHeader = header("retry-after");
  const retryDate = httpDate(retryHeader);
  const parsedRetrySeconds =
    integerHeader(retryHeader) ??
    (retryDate === undefined ? undefined : Math.max(0, Math.ceil((retryDate - serverDate) / 1000)));
  const retrySeconds =
    parsedRetrySeconds !== undefined && Number.isSafeInteger(now + parsedRetrySeconds * 1000)
      ? parsedRetrySeconds
      : undefined;
  const resetSeconds = integerHeader(header("x-ratelimit-reset"));
  const resetWait =
    primary && resetSeconds !== undefined && Number.isSafeInteger(resetSeconds * 1000)
      ? Math.max(0, Math.ceil((resetSeconds * 1000 - serverDate) / 1000))
      : undefined;
  const waits = [
    retrySeconds,
    resetWait,
    secondary && retrySeconds === undefined ? 60 : undefined,
  ].filter(
    (value): value is number => value !== undefined && Number.isSafeInteger(now + value * 1000),
  );
  const wait = waits.length === 0 ? undefined : Math.max(...waits);
  const metadata: FailureMetadata =
    wait === undefined ? {} : { retryAfterSeconds: wait, retryAt: now + wait * 1000 };
  if (primary || secondary || status === 429) {
    const rateLimit = primary ? "primary" : secondary ? "secondary" : "unknown";
    return { kind: "failure", reason: "rate-limit", ...metadata, rateLimit };
  }
  const reason: RepositoryFailureReason | SearchFailureReason =
    status === 404 && operation === "detail"
      ? "not-found"
      : status === 401 || status === 403
        ? "permission"
        : status === 422
          ? "invalid-query"
          : "unavailable";
  return { kind: "failure", reason, ...metadata };
}
