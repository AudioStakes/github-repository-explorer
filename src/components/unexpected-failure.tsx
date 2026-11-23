"use client";

import { useParams, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { parseRecoveryContext } from "@/lib/repository";
import { ContentStack } from "./layout-composition";
import { RepositoryBackLink } from "./repository-back-link";

export function UnexpectedFailure({
  retry,
  detail = false,
}: {
  retry: () => void;
  detail?: boolean;
}) {
  const params = useParams();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const owner = params["owner"];
  const context: Record<string, string | undefined> = {};
  for (const name of ["q", "sort", "page", "from"])
    context[name] = searchParams.get(name) ?? undefined;
  const recoveryHref =
    detail && typeof owner === "string" ? parseRecoveryContext(context, owner) : "/";
  return (
    <ContentStack asChild>
      <main id="main-content">
        <RepositoryBackLink href={recoveryHref} />
        <Alert role="alert">
          <AlertTitle>
            <h1>予期しないエラーが発生しました</h1>
          </AlertTitle>
          <AlertDescription>
            <p>画面を表示できませんでした。時間をおいて再試行するか、検索画面へ戻ってください。</p>
            <Button
              type="button"
              disabled={pending}
              onClick={() => {
                startTransition(retry);
              }}
            >
              {pending ? "再試行中…" : "再読み込みして再試行"}
            </Button>
          </AlertDescription>
        </Alert>
      </main>
    </ContentStack>
  );
}
