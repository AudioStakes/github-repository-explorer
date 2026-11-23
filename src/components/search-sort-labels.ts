import type { Sort } from "@/lib/search";

export const searchSortLabels: Record<Sort, string> = {
  "best-match": "関連度順",
  "stars-desc": "Star数（多い順）",
  "stars-asc": "Star数（少ない順）",
  "forks-desc": "Fork数（多い順）",
  "forks-asc": "Fork数（少ない順）",
  "updated-desc": "更新日時（新しい順）",
  "updated-asc": "更新日時（古い順）",
};
