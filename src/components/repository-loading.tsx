import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { ContentStack } from "./layout-composition";
import { RepositoryBackLink } from "./repository-back-link";

export function RepositoryLoading({ recoveryHref }: { recoveryHref: string }) {
  return (
    <ContentStack>
      <RepositoryBackLink href={recoveryHref} />
      <Empty role="status">
        <EmptyHeader>
          <EmptyMedia>
            <Spinner aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>
            <h1>リポジトリの情報を読み込んでいます</h1>
          </EmptyTitle>
        </EmptyHeader>
      </Empty>
    </ContentStack>
  );
}
