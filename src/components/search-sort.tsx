"use client";

import { useContext } from "react";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { parseListParams } from "@/lib/search";
import { SearchNavigationContext } from "./search-navigation-context";
import { searchSortLabels } from "./search-sort-labels";

export function SearchSort({ target }: { target: string }) {
  const navigation = useContext(SearchNavigationContext);
  if (navigation === null) throw new Error("SearchSort requires a list panel");
  return (
    <NativeSelect
      aria-label="並び順"
      value={navigation.selectedSort}
      onChange={(event) => {
        navigation.changeSort(target, parseListParams({ sort: event.target.value }).sort);
      }}
    >
      {Object.entries(searchSortLabels).map(([value, label]) => (
        <NativeSelectOption key={value} value={value}>
          {label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
