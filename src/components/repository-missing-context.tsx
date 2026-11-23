"use client";

import { useParams, useSearchParams } from "next/navigation";
import { parseRecoveryContext } from "@/lib/repository";
import { RepositoryMissing } from "./repository-missing";

export function RepositoryMissingContext() {
  const { owner } = useParams<{ owner: string; name: string }>();
  const searchParams = useSearchParams();
  const params: Record<string, string | undefined> = {};
  for (const name of ["q", "sort", "page", "from"]) {
    params[name] = searchParams.get(name) ?? undefined;
  }
  return <RepositoryMissing recoveryHref={parseRecoveryContext(params, owner)} />;
}
