import { describe, expect, test, vi } from "vitest";
import type * as transport from "@/lib/github";
import type { RepositoryResult, RepositoryTarget } from "@/lib/repository";
import { createRepositoryDataStore } from "@/lib/repository-cache";
import type { RepositoryDTO } from "@/lib/repository-dto";
import type { SearchResult } from "@/lib/search";
import { repositoryDTO } from "./support/repositories";

const target = { owner: "Octo", repo: "sample" };
const query = { query: "sample", page: 1, sort: "best-match" } as const;
const success = (repository: RepositoryDTO): RepositoryResult => ({ kind: "success", repository });

function harness(options: { maxEntries?: number; maxAliases?: number; maxInFlight?: number } = {}) {
  let time = 0;
  let candidates: readonly RepositoryDTO[] = [];
  const searchRepositories = vi.fn<typeof transport.searchRepositories>(
    (_query, onRepositories) => {
      onRepositories?.(candidates);
      return Promise.resolve<SearchResult>({
        kind: "success",
        total: candidates.length,
        incomplete: false,
        repositories: [],
      });
    },
  );
  const searchOwnerRepositories = vi.fn<typeof transport.searchOwnerRepositories>(
    (_query, onRepositories) => {
      onRepositories?.(candidates);
      return Promise.resolve<SearchResult>({
        kind: "success",
        total: candidates.length,
        incomplete: false,
        repositories: [],
      });
    },
  );
  const getRepository = vi.fn<typeof transport.getRepository>(() =>
    Promise.resolve<RepositoryResult>({
      kind: "failure",
      reason: "unavailable",
    }),
  );
  const store = createRepositoryDataStore({
    searchRepositories,
    searchOwnerRepositories,
    getRepository,
    now: () => time,
    ...options,
  });
  return {
    store,
    searchRepositories,
    searchOwnerRepositories,
    getRepository,
    at(value: number) {
      time = value;
    },
    seed(repositories: readonly RepositoryDTO[], owner = false) {
      candidates = repositories;
      return owner
        ? store.searchOwnerRepositories({ owner: "Octo", page: 1, sort: "best-match" })
        : store.searchRepositories(query);
    },
  };
}

function numberedRepository(id: number): RepositoryDTO {
  return repositoryDTO({ id, name: `sample-${id}`, fullName: `Octo/sample-${id}`, watchers: null });
}

function numberedTarget(id: number): RepositoryTarget {
  return { owner: "Octo", repo: `sample-${id}` };
}

describe("Server repository DTO lifecycle", () => {
  test.each([false, true])(
    "seeds a snapshot from a list and replaces every field on detail success (owner=%s)",
    async (owner) => {
      const h = harness();
      const snapshot = repositoryDTO({ watchers: null });
      const completed = repositoryDTO({
        language: null,
        pushedAt: "2026-10-26T01:00:00Z",
        description: "new description",
        stars: 0,
        forks: 0,
        openIssues: 3,
        watchers: 0,
      });
      const pending = Promise.withResolvers<RepositoryResult>();
      h.getRepository.mockReturnValue(pending.promise);
      await h.seed([snapshot], owner);

      const session = h.store.openRepositorySession(target);
      expect(session.snapshot).toEqual(snapshot);
      await Promise.resolve();
      expect(h.getRepository).toHaveBeenCalledExactlyOnceWith(target);
      pending.resolve(success(completed));
      expect(await session.detailPromise).toEqual(success(completed));
      const warm = h.store.openRepositorySession({ owner: "octo", repo: "SAMPLE" });
      expect(warm.snapshot).toEqual(completed);
      expect(await warm.detailPromise).toEqual(success(completed));
      expect(h.getRepository).toHaveBeenCalledTimes(1);
      expect(Object.isFrozen(warm.snapshot)).toBe(true);
      expect(Object.isFrozen(warm.snapshot?.owner)).toBe(true);
    },
  );

  test("search never replaces a completed DTO or extends its 60-second hard TTL", async () => {
    const h = harness();
    const complete = repositoryDTO({ watchers: 0 });
    h.getRepository.mockResolvedValue(success(complete));
    await h.store.openRepositorySession(target).detailPromise;
    h.at(59_999);
    await h.seed([repositoryDTO({ watchers: null, stars: 999, description: "new search value" })]);
    const beforeExpiry = h.store.openRepositorySession(target);
    expect(beforeExpiry.snapshot).toEqual(complete);
    await beforeExpiry.detailPromise;
    expect(h.getRepository).toHaveBeenCalledTimes(1);
    h.at(60_000);
    const expired = h.store.openRepositorySession(target);
    expect(expired.snapshot).toBeNull();
    await expired.detailPromise;
    expect(h.getRepository).toHaveBeenCalledTimes(2);
  });

  test("an incomplete DTO expires exactly at 60 seconds and is not shown while refetching", async () => {
    const h = harness();
    await h.seed([repositoryDTO({ watchers: null })]);
    h.at(60_000);
    const expired = h.store.openRepositorySession(target);
    expect(expired.snapshot).toBeNull();
    expect(await expired.detailPromise).toEqual({ kind: "failure", reason: "unavailable" });
    expect(h.getRepository).toHaveBeenCalledExactlyOnceWith(target);
  });

  test("list calls always reach their transport and never turn detail reuse into search caching", async () => {
    const h = harness();
    await h.seed([]);
    await h.seed([]);
    await h.seed([], true);
    await h.seed([], true);
    expect(h.searchRepositories).toHaveBeenCalledTimes(2);
    expect(h.searchOwnerRepositories).toHaveBeenCalledTimes(2);
  });

  test.each(["permission", "rate-limit", "timeout", "unavailable", "invalid-response"] as const)(
    "keeps a partial snapshot after %s and allows a successful retry",
    async (reason) => {
      const h = harness();
      const partial = repositoryDTO({ watchers: null });
      await h.seed([partial]);
      h.getRepository
        .mockResolvedValueOnce({ kind: "failure", reason })
        .mockResolvedValueOnce(success(repositoryDTO({ watchers: 0 })));
      const failed = h.store.openRepositorySession(target);
      expect(failed.snapshot).toEqual(partial);
      expect(await failed.detailPromise).toEqual({ kind: "failure", reason });
      const retried = h.store.openRepositorySession(target);
      expect(retried.snapshot).toEqual(partial);
      expect(await retried.detailPromise).toEqual(success(repositoryDTO({ watchers: 0 })));
      expect(h.getRepository).toHaveBeenCalledTimes(2);
    },
  );

  test("not-found evicts its DTO and every alias before a later retry", async () => {
    const h = harness();
    await h.seed([repositoryDTO({ watchers: null })]);
    h.getRepository.mockResolvedValue({ kind: "failure", reason: "not-found" });
    expect(await h.store.openRepositorySession(target).detailPromise).toEqual({
      kind: "failure",
      reason: "not-found",
    });
    const retried = h.store.openRepositorySession(target);
    expect(retried.snapshot).toBeNull();
    await retried.detailPromise;
    expect(h.getRepository).toHaveBeenCalledTimes(2);
  });

  test("canonical and requested rename aliases share one completed DTO", async () => {
    const h = harness();
    h.getRepository.mockResolvedValue(success(repositoryDTO()));
    await h.store.openRepositorySession({ owner: "Octo", repo: "old-name" }).detailPromise;
    for (const alias of [target, { owner: "octo", repo: "OLD-NAME" }]) {
      const warm = h.store.openRepositorySession(alias);
      expect(warm.snapshot).toEqual(repositoryDTO());
      await warm.detailPromise;
    }
    expect(h.getRepository).toHaveBeenCalledExactlyOnceWith({ owner: "Octo", repo: "old-name" });
  });

  test("rejects an invalid target without consuming a shared-GET slot", async () => {
    const h = harness({ maxInFlight: 1 });
    const invalid = h.store.openRepositorySession({ owner: "Octo", repo: ".." });
    expect(invalid.snapshot).toBeNull();
    expect(await invalid.detailPromise).toEqual({ kind: "failure", reason: "invalid-target" });
    await h.store.openRepositorySession(target).detailPromise;
    expect(h.getRepository).toHaveBeenCalledExactlyOnceWith(target);
  });
});

describe("Bounded shared repository storage", () => {
  test("retains 500 DTOs and evicts the least recently read DTO together with its lookup", async () => {
    const h = harness();
    await h.seed(Array.from({ length: 500 }, (_, index) => numberedRepository(index + 1)));
    const touched = h.store.openRepositorySession(numberedTarget(1));
    expect(touched.snapshot?.id).toBe(1);
    await touched.detailPromise;
    await h.seed([numberedRepository(501)]);

    const recent = h.store.openRepositorySession(numberedTarget(1));
    const oldest = h.store.openRepositorySession(numberedTarget(2));
    const newest = h.store.openRepositorySession(numberedTarget(501));
    expect(recent.snapshot?.id).toBe(1);
    expect(oldest.snapshot).toBeNull();
    expect(newest.snapshot?.id).toBe(501);
    await Promise.all([recent.detailPromise, oldest.detailPromise, newest.detailPromise]);
  });

  test("bounds path aliases independently while retained aliases still use their DTO", async () => {
    const h = harness({ maxAliases: 3 });
    h.getRepository
      .mockResolvedValueOnce(
        success(repositoryDTO({ id: 1, name: "first", fullName: "Octo/first" })),
      )
      .mockResolvedValueOnce(
        success(repositoryDTO({ id: 2, name: "second", fullName: "Octo/second" })),
      );
    await h.store.openRepositorySession({ owner: "Octo", repo: "old-first" }).detailPromise;
    await h.store.openRepositorySession({ owner: "Octo", repo: "old-second" }).detailPromise;
    const retained = h.store.openRepositorySession({ owner: "Octo", repo: "old-first" });
    expect(retained.snapshot?.id).toBe(1);
    await retained.detailPromise;
    const evicted = h.store.openRepositorySession({ owner: "Octo", repo: "first" });
    expect(evicted.snapshot).toBeNull();
    await evicted.detailPromise;
    expect(h.getRepository).toHaveBeenCalledTimes(3);
  });

  test("the default path index holds 1,000 aliases even when DTO capacity is raised", async () => {
    const h = harness({ maxEntries: 600 });
    for (let id = 1; id <= 501; id += 1) {
      h.getRepository.mockResolvedValueOnce(
        success(repositoryDTO({ id, name: `sample-${id}`, fullName: `Octo/sample-${id}` })),
      );
      await h.store.openRepositorySession({ owner: "Octo", repo: `old-${id}` }).detailPromise;
    }
    const retained = h.store.openRepositorySession(numberedTarget(2));
    expect(retained.snapshot?.id).toBe(2);
    await retained.detailPromise;
    expect(h.getRepository).toHaveBeenCalledTimes(501);
    const removed = h.store.openRepositorySession({ owner: "Octo", repo: "old-1" });
    expect(removed.snapshot).toBeNull();
    await removed.detailPromise;
    expect(h.getRepository).toHaveBeenCalledTimes(502);
  });

  test("shares case-insensitive pending GETs, caps them at 32, and releases a slot on completion", async () => {
    const h = harness();
    const pending = Promise.withResolvers<RepositoryResult>();
    h.getRepository.mockReturnValue(pending.promise);
    const sessions = Array.from({ length: 32 }, (_, index) =>
      h.store.openRepositorySession(numberedTarget(index + 1)),
    );
    const shared = h.store.openRepositorySession({ owner: "octo", repo: "SAMPLE-1" });
    expect(shared.detailPromise).toBe(sessions[0]?.detailPromise);
    const refused = h.store.openRepositorySession(numberedTarget(33));
    expect(await refused.detailPromise).toEqual({ kind: "failure", reason: "unavailable" });
    expect(h.getRepository).toHaveBeenCalledTimes(32);
    pending.resolve({ kind: "failure", reason: "timeout" });
    await Promise.all(sessions.map((session) => session.detailPromise));
    await h.store.openRepositorySession(numberedTarget(33)).detailPromise;
    expect(h.getRepository).toHaveBeenCalledTimes(33);
  });

  test.each([new Error("unexpected fixture defect"), new TypeError("unexpected fixture type")])(
    "propagates unknown failures and frees the shared slot (%s)",
    async (error) => {
      const h = harness({ maxInFlight: 1 });
      h.getRepository.mockRejectedValueOnce(error).mockResolvedValueOnce(success(repositoryDTO()));
      const first = h.store.openRepositorySession(target);
      await expect(first.detailPromise).rejects.toBe(error);
      expect(await h.store.openRepositorySession(target).detailPromise).toEqual(
        success(repositoryDTO()),
      );
      expect(h.getRepository).toHaveBeenCalledTimes(2);
    },
  );
});

describe("Response ordering and invalidation generations", () => {
  test("an older detail response cannot replace a newer response for the same repository ID", async () => {
    const h = harness();
    const older = Promise.withResolvers<RepositoryResult>();
    const newer = Promise.withResolvers<RepositoryResult>();
    h.getRepository.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    const oldSession = h.store.openRepositorySession({ owner: "Octo", repo: "old-name" });
    const newSession = h.store.openRepositorySession(target);
    newer.resolve(success(repositoryDTO({ stars: 99, watchers: 0 })));
    await newSession.detailPromise;
    older.resolve(success(repositoryDTO({ stars: 1, watchers: 1 })));
    await oldSession.detailPromise;
    const current = h.store.openRepositorySession(target);
    expect(current.snapshot).toEqual(repositoryDTO({ stars: 99, watchers: 0 }));
    await current.detailPromise;
    expect(h.getRepository).toHaveBeenCalledTimes(2);
  });

  test("a delayed not-found cannot erase a newer search mapping for the same path", async () => {
    const h = harness();
    const missing = Promise.withResolvers<RepositoryResult>();
    h.getRepository.mockReturnValueOnce(missing.promise);
    const oldSession = h.store.openRepositorySession(target);
    await h.seed([repositoryDTO({ id: 99, stars: 99, watchers: null })]);
    missing.resolve({ kind: "failure", reason: "not-found" });
    await oldSession.detailPromise;
    const current = h.store.openRepositorySession(target);
    expect(current.snapshot?.id).toBe(99);
    expect(current.snapshot?.stars).toBe(99);
    await current.detailPromise;
  });

  test("a not-found invalidation prevents an earlier pending search from resurrecting DTOs", async () => {
    const h = harness();
    await h.seed([repositoryDTO({ watchers: null })]);
    const delayed = Promise.withResolvers<void>();
    h.searchRepositories.mockImplementationOnce(async (_query, onRepositories) => {
      await delayed.promise;
      onRepositories?.([repositoryDTO({ watchers: null })]);
      return { kind: "success", total: 1, incomplete: false, repositories: [] };
    });
    const oldSearch = h.store.searchRepositories(query);
    h.getRepository.mockResolvedValueOnce({ kind: "failure", reason: "not-found" });
    await h.store.openRepositorySession(target).detailPromise;
    delayed.resolve();
    await oldSearch;
    const afterInvalidation = h.store.openRepositorySession(target);
    expect(afterInvalidation.snapshot).toBeNull();
    await afterInvalidation.detailPromise;
  });

  test("expiry invalidation prevents an older pending detail from restoring an expired generation", async () => {
    const h = harness();
    await h.seed([numberedRepository(2)]);
    const delayed = Promise.withResolvers<RepositoryResult>();
    h.getRepository.mockReturnValueOnce(delayed.promise);
    const oldSession = h.store.openRepositorySession(numberedTarget(2));
    h.at(60_000);
    const expired = h.store.openRepositorySession(numberedTarget(2));
    expect(expired.snapshot).toBeNull();
    delayed.resolve(success(numberedRepository(2)));
    await oldSession.detailPromise;
    const current = h.store.openRepositorySession(numberedTarget(2));
    expect(current.snapshot).toBeNull();
    await current.detailPromise;
    expect(h.getRepository).toHaveBeenCalledTimes(2);
  });

  test("a different repository claiming a known path removes its former ID and aliases", async () => {
    const h = harness();
    h.getRepository.mockResolvedValueOnce(success(repositoryDTO()));
    await h.store.openRepositorySession({ owner: "Octo", repo: "old-name" }).detailPromise;
    await h.seed([repositoryDTO({ id: 99, watchers: null })]);
    const newIdentity = h.store.openRepositorySession(target);
    expect(newIdentity.snapshot?.id).toBe(99);
    await newIdentity.detailPromise;
    const oldAlias = h.store.openRepositorySession({ owner: "Octo", repo: "old-name" });
    expect(oldAlias.snapshot).toBeNull();
    await oldAlias.detailPromise;
  });

  test("capacity eviction cannot be undone by a detail request that began before eviction", async () => {
    const h = harness({ maxEntries: 1 });
    await h.seed([numberedRepository(1)]);
    const pending = Promise.withResolvers<RepositoryResult>();
    h.getRepository.mockReturnValueOnce(pending.promise);
    const oldSession = h.store.openRepositorySession(numberedTarget(1));
    await h.seed([numberedRepository(2)]);
    pending.resolve(
      success(repositoryDTO({ id: 1, name: "sample-1", fullName: "Octo/sample-1", watchers: 0 })),
    );
    await oldSession.detailPromise;
    const evicted = h.store.openRepositorySession(numberedTarget(1));
    expect(evicted.snapshot).toBeNull();
    await evicted.detailPromise;
    expect(h.getRepository).toHaveBeenCalledTimes(2);
  });
});
