import { describe, expect, it } from "vitest";
import { buildOwnerHref, parseOwnerParams } from "./owner";

describe("owner list targets", () => {
  it("accepts the owner alphabet without reimplementing GitHub naming limits", () => {
    expect(parseOwnerParams("-Octo-123-", {})).toEqual({
      owner: "-Octo-123-",
      sort: "best-match",
      page: 1,
    });
  });

  it("ignores even an oversized q on an owner list and normalizes list conditions", () => {
    expect(
      parseOwnerParams("Octocat", {
        q: "x".repeat(257),
        page: ["0x10", "2"],
        sort: ["stars-asc", "updated-desc"],
        other: "ignored",
      }),
    ).toEqual({ owner: "Octocat", sort: "stars-asc", page: 16 });
  });
});

describe("owner links", () => {
  it.each([
    { sort: "best-match", page: 1, expected: {} },
    { sort: "forks-desc", page: 50, expected: { sort: "forks-desc", page: "50" } },
  ] satisfies Array<{
    sort: "best-match" | "forks-desc";
    page: number;
    expected: object;
  }>)("uses the public owner path with canonical list conditions: $expected", (value) => {
    const url = new URL(
      buildOwnerHref({ owner: "Octocat", sort: value.sort, page: value.page }),
      "https://app.example",
    );
    expect(url.origin).toBe("https://app.example");
    expect(url.pathname).toBe("/Octocat");
    expect(Object.fromEntries(url.searchParams)).toEqual(value.expected);
  });
});
