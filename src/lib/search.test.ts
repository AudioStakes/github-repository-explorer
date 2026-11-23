import { describe, expect, it } from "vitest";
import type { SearchQuery, Sort } from "./search";
import { buildSearchHref, parseListParams, parseSearchParams, searchPageCount } from "./search";

function readSearchUrl(href: string) {
  const url = new URL(href, "https://app.example");
  const params: Record<string, string | string[] | undefined> = {};
  for (const key of new Set(url.searchParams.keys())) {
    const values = url.searchParams.getAll(key);
    params[key] = values.length === 1 ? values[0] : values;
  }
  return { pathname: url.pathname, params };
}

describe("search query acceptance", () => {
  it.each([
    { name: "missing query", params: {} },
    { name: "empty query", params: { q: "" } },
    { name: "only whitespace", params: { q: " \t\n " } },
    { name: "empty first value", params: { q: ["", "react"] } },
  ])("does not search for $name", ({ params }) => {
    expect(parseSearchParams(params)).toEqual({ kind: "empty", sort: "best-match" });
  });

  it("trims the outside while preserving query syntax, internal whitespace and the first value", () => {
    expect(
      parseSearchParams({
        q: ['  language:TypeScript "two  words" C++  ', "ignored"],
        sort: "forks-desc",
        page: "0x10",
        unrelated: "ignored",
      }),
    ).toEqual({
      kind: "search",
      query: 'language:TypeScript "two  words" C++',
      sort: "forks-desc",
      page: 16,
    });
  });

  it("accepts 256 UTF-16 units after trimming", () => {
    const query = "😀".repeat(128);
    expect(parseSearchParams({ q: `  ${query}  ` })).toEqual({
      kind: "search",
      query,
      sort: "best-match",
      page: 1,
    });
  });

  it("rejects 257 UTF-16 units without truncating or trying a later query", () => {
    expect(parseSearchParams({ q: [`${"😀".repeat(128)}a`, "valid"], sort: "forks-asc" })).toEqual({
      kind: "invalid",
      sort: "forks-asc",
    });
  });
});

describe("list condition normalization", () => {
  it.each([
    ["01", 1],
    ["1.0", 1],
    ["1e0", 1],
    [" 1 ", 1],
    ["0x10", 16],
    ["0b10", 2],
    ["0o2", 2],
    ["50", 50],
  ])("accepts Number-compatible page %j as %i", (value, page) => {
    expect(parseListParams({ page: value })).toEqual({ sort: "best-match", page });
  });

  it.each([undefined, "", " \t", "0", "-0", "-2", "1.5", "51", "NaN", "Infinity"])(
    "replaces invalid page %j with one rather than clamping or truncating",
    (page) => {
      expect(parseListParams({ page })).toEqual({ sort: "best-match", page: 1 });
    },
  );

  const sorts: Sort[] = [
    "best-match",
    "stars-desc",
    "stars-asc",
    "forks-desc",
    "forks-asc",
    "updated-desc",
    "updated-asc",
  ];
  it.each(sorts)("accepts sort %s", (sort) => {
    expect(parseListParams({ sort })).toEqual({ sort, page: 1 });
  });

  it.each([undefined, "", "unknown"])("defaults sort %j to best match", (sort) => {
    expect(parseListParams({ sort })).toEqual({ sort: "best-match", page: 1 });
  });

  it("uses the first page and sort even when later values are valid", () => {
    expect(parseListParams({ page: ["bad", "2"], sort: ["unknown", "stars-desc"] })).toEqual({
      sort: "best-match",
      page: 1,
    });
  });
});

describe("generated search links", () => {
  it.each([
    {
      query: { query: 'path:a/b "two words" & C++', sort: "best-match", page: 1 },
      expected: { q: 'path:a/b "two words" & C++' },
    },
    {
      query: { query: "react", sort: "updated-asc", page: 16 },
      expected: { q: "react", sort: "updated-asc", page: "16" },
    },
  ] satisfies Array<{ query: { query: string; sort: Sort; page: number }; expected: object }>)(
    "encodes a query and omits only default conditions: $query",
    ({ query, expected }) => {
      const url = new URL(buildSearchHref(query), "https://app.example");
      expect(url.origin).toBe("https://app.example");
      expect(url.pathname).toBe("/search");
      expect(Object.fromEntries(url.searchParams)).toEqual(expected);
    },
  );
});

describe("search page count", () => {
  it.each([
    [0, 1],
    [20, 1],
    [21, 2],
    [1_000, 50],
    [1_001, 50],
  ])("gives %i results %i pages within the one-to-fifty range", (total, pages) => {
    expect(searchPageCount(total)).toBe(pages);
  });
});

describe("search URL laws within the normal search domain", () => {
  it.each([
    { query: "a", sort: "best-match", page: 1 },
    { query: "C++ & 日本語", sort: "stars-desc", page: 50 },
    { query: "😀".repeat(128), sort: "stars-asc", page: 16 },
    { query: '"two  words" language:TypeScript', sort: "forks-desc", page: 2 },
    { query: "path:a/b #%", sort: "forks-asc", page: 3 },
    { query: "café", sort: "updated-desc", page: 49 },
    { query: "x", sort: "updated-asc", page: 1 },
  ] satisfies SearchQuery[])(
    "round-trips independent conditions for $sort at page $page",
    (expected) => {
      const generated = buildSearchHref(expected);
      expect(parseSearchParams(readSearchUrl(generated).params)).toEqual({
        kind: "search",
        ...expected,
      });
    },
  );

  function canonicalSearchHref(href: string) {
    const parsed = parseSearchParams(readSearchUrl(href).params);
    if (parsed.kind !== "search") throw new Error("The URL must be in the normal search domain");
    return buildSearchHref(parsed);
  }

  it.each([
    {
      name: "Number-compatible page and unknown keys",
      href: "/search?q=C%2B%2B+%26+%E6%97%A5%E6%9C%AC%E8%AA%9E&sort=stars-desc&page=0x10&unknown=value",
      expected: { query: "C++ & 日本語", sort: "stars-desc", page: 16 },
    },
    {
      name: "ordered duplicate values with invalid first list conditions",
      href: "/search?page=bad&page=2&sort=unknown&sort=stars-desc&q=first&q=second",
      expected: { query: "first", sort: "best-match", page: 1 },
    },
    {
      name: "trimmed query and explicit defaults in a different key order",
      href: "/search?sort=best-match&page=1.0&q=++%F0%9F%98%80++&extra=ignored",
      expected: { query: "😀", sort: "best-match", page: 1 },
    },
  ] satisfies Array<{ name: string; href: string; expected: SearchQuery }>)(
    "preserves meaning and reaches an idempotent normal form for $name",
    ({ href, expected }) => {
      expect(parseSearchParams(readSearchUrl(href).params)).toEqual({
        kind: "search",
        ...expected,
      });
      const once = canonicalSearchHref(href);
      expect(parseSearchParams(readSearchUrl(once).params)).toEqual({
        kind: "search",
        ...expected,
      });
      const twice = canonicalSearchHref(once);
      expect(readSearchUrl(twice)).toEqual(readSearchUrl(once));
    },
  );
});
