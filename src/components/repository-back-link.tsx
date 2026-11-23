import Link from "next/link";
import { Button } from "@/components/ui/button";

export function RepositoryBackLink({ href }: { href: string }) {
  const [pathname = "/", search = ""] = href.split("?");
  return (
    <Button variant="link" asChild>
      <Link href={{ pathname, search: search.length > 0 ? `?${search}` : "" }}>
        <span aria-hidden="true">←&nbsp;</span>
        {href === "/" ? "検索画面へ戻る" : "検索結果へ戻る"}
      </Link>
    </Button>
  );
}
