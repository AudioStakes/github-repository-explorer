import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { ContentStack } from "./layout-composition";
import { RepositoryBackLink } from "./repository-back-link";

export function RepositoryMissing({ recoveryHref }: { recoveryHref: string }) {
  return (
    <ContentStack>
      <RepositoryBackLink href={recoveryHref} />
      <Empty role="status">
        <EmptyHeader>
          <EmptyTitle>
            <h1>リポジトリが見つかりません</h1>
          </EmptyTitle>
          <EmptyDescription>
            この名前の公開リポジトリを確認できませんでした。名前が変わったか、削除・非公開になっている可能性があります。
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </ContentStack>
  );
}
