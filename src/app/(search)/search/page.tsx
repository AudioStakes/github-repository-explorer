import { io } from "next/cache";
import { RepositoryResults } from "@/components/repository-results";
import { RequestFailure } from "@/components/request-failure";
import { ResultsArrivalFocus } from "@/components/results-arrival-focus";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { searchRepositories } from "@/lib/repository-data";
import { buildSearchHref, parseSearchParams } from "@/lib/search";

// Approved search-route exception: see AGENTS.md and README.md.
export const instant = false;

export default async function Search({ searchParams }: PageProps<"/search">) {
  const params = await searchParams;
  const search = parseSearchParams(params);
  if (search.kind === "empty") return null;
  if (search.kind === "invalid")
    return (
      <Alert role="status">
        <AlertTitle>
          <h1>検索キーワードを短くしてください</h1>
        </AlertTitle>
        <AlertDescription>検索キーワードは256文字以内で入力してください。</AlertDescription>
      </Alert>
    );
  await io();
  const result = await searchRepositories(search);
  return (
    <ResultsArrivalFocus destination={buildSearchHref(search)}>
      {result.kind === "failure" ? (
        <RequestFailure failure={result} scope="search" />
      ) : (
        <RepositoryResults search={search} result={result} />
      )}
    </ResultsArrivalFocus>
  );
}
