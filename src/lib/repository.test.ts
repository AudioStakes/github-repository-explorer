import { describe, expect, it } from "vitest";
import { parseOwnerParams } from "./owner";
import { parseRecoveryContext, parseRepositoryTarget } from "./repository";

describe("owner and repository targets", () => {
  it.each(["", ".", "..", " octocat", "octo/cat", "octo\\cat", "user:other", "日本語"])(
    "rejects owner %j instead of widening or changing the requested owner",
    (owner) => {
      expect(parseOwnerParams(owner, {})).toBeNull();
      expect(parseRepositoryTarget(owner, "demo")).toBeNull();
    },
  );

  it.each(["demo_repo.v2", ".git", "日本語@repo", " repo ", "%2Frepo"])(
    "preserves safe repository segment %j without trimming or decoding again",
    (repo) => {
      expect(parseRepositoryTarget("Octocat", repo)).toEqual({ owner: "Octocat", repo });
    },
  );

  it.each(["", ".", "..", "a/b", "a\\b", "a\nb", "a\u007fb", "a\u0085b"])(
    "rejects unsafe repository segment %j",
    (repo) => {
      expect(parseRepositoryTarget("Octocat", repo)).toBeNull();
    },
  );
});

describe("safe detail recovery", () => {
  it.each([
    {
      name: "owner origin ignores the query and retains list conditions",
      params: { from: "owner", q: "x".repeat(257), sort: "stars-desc", page: "3" },
      path: "/Octocat",
      query: { sort: "stars-desc", page: "3" },
    },
    {
      name: "first values define the owner origin",
      params: { from: ["owner", "unknown"], sort: ["unknown", "stars-desc"], page: ["bad", "2"] },
      path: "/Octocat",
      query: {},
    },
    {
      name: "search origin retains the trimmed query and normalized conditions",
      params: { q: ["  react  ", "ignored"], sort: "forks-asc", page: "0b10" },
      path: "/search",
      query: { q: "react", sort: "forks-asc", page: "2" },
    },
    {
      name: "invalid conditions do not discard a valid search origin",
      params: { q: "react", sort: "unknown", page: "51" },
      path: "/search",
      query: { q: "react" },
    },
  ])("$name", ({ params, path, query }) => {
    const url = new URL(parseRecoveryContext(params, "Octocat"), "https://app.example");
    expect(url.origin).toBe("https://app.example");
    expect(url.pathname).toBe(path);
    expect(Object.fromEntries(url.searchParams)).toEqual(query);
  });

  it.each([
    { name: "no context", params: {} },
    { name: "blank first query", params: { q: [" ", "react"] } },
    { name: "oversized query", params: { q: "x".repeat(257) } },
    { name: "empty explicit origin", params: { from: "", q: "react" } },
    { name: "unknown first origin", params: { from: ["unknown", "owner"], q: "react" } },
    { name: "external origin", params: { from: "https://evil.example", q: "react" } },
    { name: "unknown return URL", params: { returnTo: "https://evil.example" } },
  ])("uses the known root for $name", ({ params }) => {
    expect(parseRecoveryContext(params, "Octocat")).toBe("/");
  });

  it("does not use a malformed owner as a recovery path", () => {
    expect(parseRecoveryContext({ from: "owner" }, "../other")).toBe("/");
  });
});
