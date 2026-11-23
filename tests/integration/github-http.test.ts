import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { getRepository, searchOwnerRepositories, searchRepositories } from "@/lib/github";
import { createRepositoryDataStore } from "@/lib/repository-cache";
import type { RepositoryDTO } from "@/lib/repository-dto";
import type { Sort } from "@/lib/search";
import { githubRepository, repositoryDTO } from "./support/repositories";

const server = setupServer();
const requests: Request[] = [];
let unhandledFrames = 0;
const query = { query: "sample", page: 1, sort: "best-match" } as const;
const target = { owner: "Octo", repo: "sample" };

function searchResponse(items: unknown[] = [githubRepository()]) {
  return { total_count: items.length, incomplete_results: false, items };
}

beforeAll(() => {
  server.events.on("request:start", ({ request }) => requests.push(request));
  server.listen({
    onUnhandledFrame: ({ defaults }) => {
      unhandledFrames += 1;
      defaults.error();
    },
  });
});

beforeEach(() => {
  requests.length = 0;
  unhandledFrames = 0;
  vi.stubEnv("APP_DEPLOYMENT", "local");
  vi.stubEnv("GITHUB_TOKEN", undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  server.resetHandlers();
  expect(unhandledFrames, "Every HTTP request must have an explicit fixture handler").toBe(0);
});
afterAll(() => server.close());

describe("GitHub HTTP request contract", () => {
  const sorts: Array<{ value: Sort; sort: string | null; order: string | null }> = [
    { value: "best-match", sort: null, order: null },
    { value: "stars-desc", sort: "stars", order: "desc" },
    { value: "stars-asc", sort: "stars", order: "asc" },
    { value: "forks-desc", sort: "forks", order: "desc" },
    { value: "forks-asc", sort: "forks", order: "asc" },
    { value: "updated-desc", sort: "updated", order: "desc" },
    { value: "updated-asc", sort: "updated", order: "asc" },
  ];

  test.each(sorts)("preserves literal search syntax and maps $value", async (sort) => {
    server.use(
      http.get("https://api.github.com/search/repositories", () =>
        HttpResponse.json(searchResponse([])),
      ),
    );

    const result = await searchRepositories({
      query: 'C++ "日本 語" stars:>2',
      page: 50,
      sort: sort.value,
    });

    expect(result).toEqual({ kind: "success", total: 0, incomplete: false, repositories: [] });
    expect(requests).toHaveLength(1);
    const request = requests[0];
    expect(request).toBeDefined();
    const url = new URL(request?.url ?? "https://invalid.example");
    expect(url.origin).toBe("https://api.github.com");
    expect(url.searchParams.get("q")).toBe('C++ "日本 語" stars:>2 is:public');
    expect(url.searchParams.get("sort")).toBe(sort.sort);
    expect(url.searchParams.get("order")).toBe(sort.order);
    expect(url.searchParams.get("page")).toBe("50");
    expect(url.searchParams.get("per_page")).toBe("20");
    expect(request?.headers.get("x-github-api-version")).toBe("2026-03-10");
    expect(request?.headers.get("authorization")).toBeNull();
  });

  test("owner listings include forks with the same validated owner, paging and sort", async () => {
    server.use(
      http.get("https://api.github.com/search/repositories", () =>
        HttpResponse.json(searchResponse([])),
      ),
    );
    await searchOwnerRepositories({ owner: "Octo-team", page: 3, sort: "forks-asc" });
    expect(requests).toHaveLength(1);
    expect(new URL(requests[0]?.url ?? "https://invalid.example").searchParams).toEqual(
      new URLSearchParams({
        q: "user:Octo-team fork:true is:public",
        sort: "forks",
        order: "asc",
        page: "3",
        per_page: "20",
      }),
    );
    expect(
      await searchOwnerRepositories({ owner: "Octo is:private", page: 1, sort: "best-match" }),
    ).toEqual({ kind: "failure", reason: "invalid-query" });
    expect(requests).toHaveLength(1);
  });

  test("detail uses the fixed API origin and the token only as an authorization header", async () => {
    vi.stubEnv("APP_DEPLOYMENT", "public");
    vi.stubEnv("GITHUB_TOKEN", "integration-only-token");
    server.use(
      http.get("https://api.github.com/repos/Octo/demo_repo.v2", () =>
        HttpResponse.json(
          githubRepository({ name: "demo_repo.v2", full_name: "Octo/demo_repo.v2" }),
        ),
      ),
    );

    expect(await getRepository({ owner: "Octo", repo: "demo_repo.v2" })).toEqual({
      kind: "success",
      repository: repositoryDTO({ name: "demo_repo.v2", fullName: "Octo/demo_repo.v2" }),
    });
    expect(requests).toHaveLength(1);
    expect(requests[0]?.url).toBe("https://api.github.com/repos/Octo/demo_repo.v2");
    expect(requests[0]?.headers.get("authorization")).toBe("token integration-only-token");
    expect(requests[0]?.headers.get("x-github-api-version")).toBe("2026-03-10");
  });

  test("public server configuration without a token makes no HTTP request", async () => {
    vi.stubEnv("APP_DEPLOYMENT", "public");
    expect(await searchRepositories(query)).toEqual({ kind: "failure", reason: "configuration" });
    expect(await getRepository(target)).toEqual({ kind: "failure", reason: "configuration" });
    expect(requests).toEqual([]);
  });

  test("SDK path encoding keeps punctuation and non-ASCII names in one repository segment", async () => {
    server.use(
      http.get("https://api.github.com/repos/Octo/:repo", () =>
        HttpResponse.json(githubRepository({ name: "日本+ #?.v2", full_name: "Octo/日本+ #?.v2" })),
      ),
    );
    const fetchCall = vi.spyOn(globalThis, "fetch");
    expect(await getRepository({ owner: "Octo", repo: "日本+ #?.v2" })).toEqual({
      kind: "success",
      repository: repositoryDTO({ name: "日本+ #?.v2", fullName: "Octo/日本+ #?.v2" }),
    });
    expect(requests[0]?.url).toBe(
      "https://api.github.com/repos/Octo/%E6%97%A5%E6%9C%AC%2B%20%23%3F.v2",
    );
    expect(fetchCall).toHaveBeenCalledTimes(1);
    expect(fetchCall.mock.calls[0]?.[1]?.cache).toBe("no-store");
    expect(fetchCall.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  test("unsafe detail targets are rejected before transport", async () => {
    expect(await getRepository({ owner: "Octo", repo: "../sample" })).toEqual({
      kind: "failure",
      reason: "invalid-target",
    });
    expect(requests).toEqual([]);
  });
});

describe("GitHub response boundary", () => {
  test("maps zero and null values without substituting watchers_count or stripping PR-inclusive issues", async () => {
    server.use(
      http.get("https://api.github.com/repos/Octo/sample", () =>
        HttpResponse.json(
          githubRepository({
            language: null,
            description: null,
            stargazers_count: 0,
            forks_count: 0,
            open_issues_count: 0,
            subscribers_count: 0,
          }),
        ),
      ),
    );
    expect(await getRepository(target)).toEqual({
      kind: "success",
      repository: repositoryDTO({
        language: null,
        description: null,
        stars: 0,
        forks: 0,
        openIssues: 0,
        watchers: 0,
      }),
    });
  });

  test("keeps usable rows, marks optional list metadata unknown, and seeds only complete validated DTOs", async () => {
    const complete = githubRepository();
    const unknownMetadata = githubRepository({
      id: 18,
      name: "list-only",
      full_name: "Octo/list-only",
      owner: null,
      stargazers_count: undefined,
      forks_count: -1,
      language: 10,
      pushed_at: "not-a-date",
    });
    const mismatchedIdentity = githubRepository({ id: 19, full_name: "another/sample" });
    const incompleteDTO = githubRepository({ id: 20, open_issues_count: undefined });
    server.use(
      http.get("https://api.github.com/search/repositories", () =>
        HttpResponse.json({
          ...searchResponse([complete, unknownMetadata, mismatchedIdentity, incompleteDTO]),
          incomplete_results: true,
          total_count: 9000,
        }),
      ),
    );
    const seeded = vi.fn<(repositories: readonly RepositoryDTO[]) => void>();

    const result = await searchRepositories(query, seeded);

    expect(result).toMatchObject({ kind: "success", total: 9000, incomplete: true });
    if (result.kind !== "success") throw new Error("Expected search success");
    expect(result.repositories).toHaveLength(4);
    expect(result.repositories[1]).toEqual({
      id: 18,
      name: "list-only",
      fullName: "Octo/list-only",
      owner: null,
      stars: null,
      forks: null,
      pushedAt: null,
    });
    expect(seeded).toHaveBeenCalledExactlyOnceWith([repositoryDTO({ watchers: null })]);
  });

  test.each([
    { name: "missing total", response: { incomplete_results: false, items: [] } },
    { name: "missing completeness", response: { total_count: 0, items: [] } },
    { name: "missing identity", response: searchResponse([githubRepository({ id: undefined })]) },
    {
      name: "invalid avatar",
      response: searchResponse([
        githubRepository({
          owner: { login: "Octo", avatar_url: "https://untrusted.example/u/17" },
        }),
      ]),
    },
    { name: "private result", response: searchResponse([githubRepository({ private: true })]) },
  ])("fails the whole search for $name without seeding", async ({ response }) => {
    server.use(
      http.get("https://api.github.com/search/repositories", () => HttpResponse.json(response)),
    );
    const seeded = vi.fn();
    expect(await searchRepositories(query, seeded)).toEqual({
      kind: "failure",
      reason: "invalid-response",
    });
    expect(seeded).not.toHaveBeenCalled();
  });

  test.each([
    {
      name: "missing watcher count",
      data: { subscribers_count: undefined },
      reason: "invalid-response",
    },
    {
      name: "missing issue count",
      data: { open_issues_count: undefined },
      reason: "invalid-response",
    },
    { name: "negative count", data: { stargazers_count: -1 }, reason: "invalid-response" },
    {
      name: "missing nullable language",
      data: { language: undefined },
      reason: "invalid-response",
    },
    { name: "invalid timestamp", data: { pushed_at: "yesterday" }, reason: "invalid-response" },
    {
      name: "different repository at this URL",
      data: { name: "other", full_name: "Octo/other" },
      reason: "invalid-response",
    },
    {
      name: "inconsistent full name",
      data: { full_name: "other/sample" },
      reason: "invalid-response",
    },
    { name: "private repository", data: { private: true }, reason: "not-found" },
  ])("rejects $name without fabricating detail values", async ({ data, reason }) => {
    server.use(
      http.get("https://api.github.com/repos/Octo/sample", () =>
        HttpResponse.json(githubRepository(data)),
      ),
    );
    expect(await getRepository(target)).toEqual({ kind: "failure", reason });
  });

  test("accepts an upstream rename only after the response resolves to its canonical repository URL", async () => {
    server.use(
      http.get(
        "https://api.github.com/repos/Octo/old-name",
        () =>
          new HttpResponse(null, {
            status: 301,
            headers: { location: "https://api.github.com/repositories/17" },
          }),
      ),
      http.get("https://api.github.com/repositories/17", () =>
        HttpResponse.json(githubRepository()),
      ),
    );
    expect(await getRepository({ owner: "Octo", repo: "old-name" })).toEqual({
      kind: "success",
      repository: repositoryDTO(),
    });
    expect(requests).toHaveLength(2);
  });

  test("rejects a matching DTO when an upstream redirect resolves outside GitHub", async () => {
    server.use(
      http.get(
        "https://api.github.com/repos/Octo/sample",
        () =>
          new HttpResponse(null, {
            status: 301,
            headers: { location: "https://mirror.example/repos/Octo/sample" },
          }),
      ),
      http.get("https://mirror.example/repos/Octo/sample", () =>
        HttpResponse.json(githubRepository()),
      ),
    );
    expect(await getRepository(target)).toEqual({ kind: "failure", reason: "invalid-response" });
  });

  test("connects search DTO seeding to one Watcher completion and a warm detail reuse", async () => {
    server.use(
      http.get("https://api.github.com/search/repositories", () =>
        HttpResponse.json(searchResponse()),
      ),
      http.get("https://api.github.com/repos/Octo/sample", () =>
        HttpResponse.json(githubRepository({ subscribers_count: 0, stargazers_count: 31 })),
      ),
    );
    const store = createRepositoryDataStore({
      searchRepositories,
      searchOwnerRepositories,
      getRepository,
    });
    await store.searchRepositories(query);
    const session = store.openRepositorySession(target);
    expect(session.snapshot).toEqual(repositoryDTO({ watchers: null }));
    expect(await session.detailPromise).toEqual({
      kind: "success",
      repository: repositoryDTO({ watchers: 0, stars: 31 }),
    });
    const warm = store.openRepositorySession(target);
    expect(warm.snapshot).toEqual(repositoryDTO({ watchers: 0, stars: 31 }));
    expect(await warm.detailPromise).toEqual({ kind: "success", repository: warm.snapshot });
    expect(requests.map((request) => new URL(request.url).pathname)).toEqual([
      "/search/repositories",
      "/repos/Octo/sample",
    ]);
  });
});

describe("GitHub failure and recovery contract", () => {
  test.each([
    { status: 401, searchReason: "permission", detailReason: "permission" },
    { status: 404, searchReason: "unavailable", detailReason: "not-found" },
    { status: 503, searchReason: "unavailable", detailReason: "unavailable" },
  ])(
    "maps HTTP $status through the real SDK without retrying",
    async ({ status, searchReason, detailReason }) => {
      server.use(
        http.get("https://api.github.com/*", () =>
          HttpResponse.json({ message: "fixture failure" }, { status }),
        ),
      );
      expect(await searchRepositories(query)).toEqual({ kind: "failure", reason: searchReason });
      expect(await getRepository(target)).toEqual({ kind: "failure", reason: detailReason });
      expect(requests).toHaveLength(2);
    },
  );

  test("SDK rate-limit headers reach safe recovery metadata without a retry", async () => {
    const localNow = 1_900_000_000_000;
    vi.spyOn(Date, "now").mockReturnValue(localNow);
    server.use(
      http.get("https://api.github.com/search/repositories", () =>
        HttpResponse.json(
          { message: "API rate limit exceeded" },
          {
            status: 403,
            headers: {
              date: "Fri, 15 Jan 2027 08:00:00 GMT",
              "x-ratelimit-remaining": "0",
              "x-ratelimit-reset": "1800000120",
              "retry-after": "30",
            },
          },
        ),
      ),
    );

    expect(await searchRepositories(query)).toEqual({
      kind: "failure",
      reason: "rate-limit",
      rateLimit: "primary",
      retryAfterSeconds: 120,
      retryAt: 1_900_000_120_000,
    });
    expect(requests).toHaveLength(1);
  });

  test("network failure is unavailable and diagnostics omit query, target and token", async () => {
    vi.stubEnv("GITHUB_TOKEN", "integration-only-token");
    server.use(http.get("https://api.github.com/search/repositories", () => HttpResponse.error()));
    expect(await searchRepositories({ ...query, query: "confidential-search-text" })).toEqual({
      kind: "failure",
      reason: "unavailable",
    });
    expect(requests).toHaveLength(1);
    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      JSON.stringify({
        event: "github-request-failed",
        operation: "search",
        reason: "unavailable",
        status: 500,
      }),
    );
  });

  test.each(["search", "detail"] as const)(
    "%s aborts a pending SDK request at the configured deadline",
    async (operation) => {
      const controller = new AbortController();
      const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(controller.signal);
      const started = Promise.withResolvers<void>();
      const release = Promise.withResolvers<void>();
      server.use(
        http.get("https://api.github.com/*", async () => {
          started.resolve();
          await release.promise;
          return HttpResponse.json(operation === "search" ? searchResponse() : githubRepository());
        }),
      );
      const result = operation === "search" ? searchRepositories(query) : getRepository(target);
      try {
        await started.promise;
        controller.abort(new DOMException("fixture deadline", "TimeoutError"));
        expect(await result).toEqual({ kind: "failure", reason: "timeout" });
        expect(timeout).toHaveBeenCalledExactlyOnceWith(10_000);
        expect(requests).toHaveLength(1);
      } finally {
        release.resolve();
      }
    },
  );

  test("the deadline also covers a JSON body that has begun streaming", async () => {
    const controller = new AbortController();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(controller.signal);
    const readingBody = Promise.withResolvers<void>();
    const receivedHeaders = Promise.withResolvers<void>();
    const onResponse = () => receivedHeaders.resolve();
    server.events.on("response:mocked", onResponse);
    let closeBody: (() => void) | undefined;
    const stream = new ReadableStream<Uint8Array>({
      start(body) {
        body.enqueue(new TextEncoder().encode('{"total_count":'));
        closeBody = () => body.close();
      },
      pull() {
        readingBody.resolve();
      },
    });
    server.use(
      http.get(
        "https://api.github.com/search/repositories",
        () => new HttpResponse(stream, { headers: { "content-type": "application/json" } }),
      ),
    );
    const result = searchRepositories(query);
    try {
      await Promise.all([readingBody.promise, receivedHeaders.promise]);
      controller.abort(new DOMException("fixture body deadline", "TimeoutError"));
      expect(await result).toEqual({ kind: "failure", reason: "timeout" });
      expect(timeout).toHaveBeenCalledExactlyOnceWith(10_000);
      expect(requests).toHaveLength(1);
    } finally {
      server.events.removeListener("response:mocked", onResponse);
      closeBody?.();
    }
  });
});
