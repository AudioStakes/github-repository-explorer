import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { RepositoryResult } from "@/lib/repository";
import type { SearchResult } from "@/lib/search";
import { RetrySearch } from "./retry-search";

type Failure = Extract<SearchResult | RepositoryResult, { kind: "failure" }>;
type Scope = "search" | "owner" | "detail";

function failureMessage(failure: Failure, scope: Scope): string {
  switch (failure.reason) {
    case "configuration":
      return "取得に必要なサーバー設定を確認できませんでした。時間をおいて、もう一度お試しください。";
    case "permission":
      return "GitHubへのアクセスが許可されませんでした。時間をおいて再試行するか、トップページから別のリポジトリを検索してください。";
    case "rate-limit": {
      const wait =
        failure.retryAfterSeconds === undefined
          ? "待機時間を確認できないため、時間をおいて再試行してください。"
          : "指定された待機時間が経過してから再試行してください。";
      if (failure.rateLimit === "primary") return `GitHub APIの利用回数の上限に達しました。${wait}`;
      if (failure.rateLimit === "secondary")
        return `GitHubが一時的にリクエストを制限しています。${wait}`;
      return `GitHubの利用制限により、情報を取得できませんでした。${wait}`;
    }
    case "timeout":
      return "GitHubからの応答を時間内に取得できませんでした。時間をおいて再試行してください。";
    case "invalid-response":
      return "GitHubから受け取った情報を確認できませんでした。時間をおいて再試行してください。";
    case "invalid-query":
      return scope === "search"
        ? "GitHubで検索条件を受け付けられませんでした。キーワードを見直すか、時間をおいて再試行してください。"
        : scope === "owner"
          ? "このownerのリポジトリを検索できませんでした。トップページから別のリポジトリを検索してください。"
          : "対象の指定を受け付けられませんでした。トップページから別のリポジトリを検索してください。";
    case "not-found":
    case "invalid-target":
      return "この名前の公開リポジトリを確認できませんでした。トップページから別のリポジトリを検索してください。";
    case "unavailable":
      return scope === "owner"
        ? "このownerのリポジトリを検索できませんでした。再読み込みして再試行するか、トップページから別のリポジトリを検索してください。"
        : scope === "detail"
          ? "GitHubからリポジトリの情報を取得できませんでした。時間をおいて、再読み込みしてください。"
          : "GitHubから検索結果を取得できませんでした。時間をおいて、検索をやり直してください。";
  }
}

export function RequestFailure({ failure, scope }: { failure: Failure; scope: Scope }) {
  return (
    <Alert role="status">
      <AlertTitle>
        <h1>{scope === "detail" ? "リポジトリを表示できませんでした" : "検索できませんでした"}</h1>
      </AlertTitle>
      <AlertDescription>
        <p>{failureMessage(failure, scope)}</p>
        <RetrySearch
          {...(failure.retryAfterSeconds === undefined
            ? {}
            : { retryAfterSeconds: failure.retryAfterSeconds })}
          {...(failure.retryAt === undefined ? {} : { retryAt: failure.retryAt })}
        />
      </AlertDescription>
    </Alert>
  );
}
