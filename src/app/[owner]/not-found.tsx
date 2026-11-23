import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";

export default function OwnerNotFound() {
  return (
    <main id="main-content">
      <Empty role="status">
        <EmptyHeader>
          <EmptyTitle>
            <h1>ownerを表示できませんでした</h1>
          </EmptyTitle>
          <EmptyDescription>トップページから別のリポジトリを検索してください。</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" asChild>
            <Link href="/">検索画面へ戻る</Link>
          </Button>
        </EmptyContent>
      </Empty>
    </main>
  );
}
