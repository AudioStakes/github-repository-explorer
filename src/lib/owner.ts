import { z } from "zod";
import type { Sort } from "./search";
import { parseListParams } from "./search";

export const ownerSchema = z.string().regex(/^[A-Za-z0-9-]+$/u);
export type OwnerQuery = { owner: string; sort: Sort; page: number };

export function parseOwnerParams(
  owner: string,
  params: Record<string, string | string[] | undefined>,
): OwnerQuery | null {
  const parsed = ownerSchema.safeParse(owner);
  return parsed.success ? { owner: parsed.data, ...parseListParams(params) } : null;
}

export function buildOwnerHref(query: OwnerQuery): `/${string}` {
  const params = new URLSearchParams();
  if (query.sort !== "best-match") params.set("sort", query.sort);
  if (query.page !== 1) params.set("page", String(query.page));
  const path = `/${encodeURIComponent(query.owner)}` as const;
  return params.size === 0 ? path : `${path}?${params.toString()}`;
}
