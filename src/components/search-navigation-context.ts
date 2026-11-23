"use client";

import { createContext } from "react";
import type { Sort } from "@/lib/search";

type SearchNavigation = {
  selectedSort: Sort;
  pending: boolean;
  changeSort: (target: string, sort: Sort) => void;
};

export const SearchNavigationContext = createContext<SearchNavigation | null>(null);
