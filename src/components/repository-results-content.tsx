"use client";

import type { ReactNode } from "react";
import { useContext } from "react";
import { useFormStatus } from "react-dom";
import { Item, ItemContent, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import { SearchNavigationContext } from "./search-navigation-context";

export function RepositoryResultsContent({ children }: { children: ReactNode }) {
  const { pending: formPending } = useFormStatus();
  const navigation = useContext(SearchNavigationContext);
  const pending = formPending || (navigation?.pending ?? false);
  return (
    <>
      {pending && (
        <Item role="status">
          <ItemMedia>
            <Spinner aria-hidden="true" />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>更新中…</ItemTitle>
          </ItemContent>
        </Item>
      )}
      <div aria-busy={pending}>{children}</div>
    </>
  );
}
