import "server-only";
import type * as transport from "./github";
import type { RepositoryResult, RepositoryTarget } from "./repository";
import { parseRepositoryTarget } from "./repository";
import type { RepositoryCacheEntry, RepositoryDTO } from "./repository-dto";

// This store is shared only inside one server process; misses always use the transport.
export function createRepositoryDataStore(dependencies: {
  searchRepositories: typeof transport.searchRepositories;
  searchOwnerRepositories: typeof transport.searchOwnerRepositories;
  getRepository: typeof transport.getRepository;
  now?: () => number;
  maxEntries?: number;
  maxAliases?: number;
  maxInFlight?: number;
}) {
  const now = dependencies.now ?? Date.now;
  const ttl = 60_000;
  const maxEntries = dependencies.maxEntries ?? 500;
  const maxAliases = dependencies.maxAliases ?? 1_000;
  const maxInFlight = dependencies.maxInFlight ?? 32;
  const entries = new Map<number, RepositoryCacheEntry>();
  const aliases = new Map<string, number>();
  const entryOrders = new Map<number, number>();
  const aliasOrders = new Map<string, number>();
  const inFlight = new Map<string, Promise<RepositoryResult>>();
  let sequence = 0;
  let epoch = 0;

  function path(target: RepositoryTarget) {
    return `${target.owner}/${target.repo}`.toLowerCase();
  }

  function removeEntry(id: number) {
    entries.delete(id);
    entryOrders.delete(id);
    for (const [alias, value] of aliases) {
      if (value === id) {
        aliases.delete(alias);
        aliasOrders.delete(alias);
      }
    }
  }

  function prune() {
    let removed = false;
    const time = now();
    for (const [id, entry] of entries) {
      if (entry.expiresAt <= time) {
        removeEntry(id);
        removed = true;
      }
    }
    // An old response must not resurrect an entry after it was removed.
    if (removed) epoch += 1;
  }

  function begin() {
    prune();
    return { order: ++sequence, epoch };
  }

  function read(alias: string) {
    const id = aliases.get(alias);
    const entry = id === undefined ? undefined : entries.get(id);
    if (entry === undefined) return null;
    entries.delete(entry.data.id);
    entries.set(entry.data.id, entry);
    return entry.data;
  }

  function save(
    repository: RepositoryDTO,
    requestedPath: string | null,
    stamp: ReturnType<typeof begin>,
  ) {
    const canonicalPath = path({ owner: repository.owner.login, repo: repository.name });
    const paths = requestedPath === null ? [canonicalPath] : [canonicalPath, requestedPath];
    if (
      stamp.epoch !== epoch ||
      (entryOrders.get(repository.id) ?? 0) > stamp.order ||
      paths.some((alias) => (aliasOrders.get(alias) ?? 0) > stamp.order)
    )
      return;
    const current = entries.get(repository.id);
    let removed = false;
    for (const alias of paths) {
      const previousId = aliases.get(alias);
      if (previousId !== undefined && previousId !== repository.id) {
        removeEntry(previousId);
        removed = true;
      }
    }
    if (repository.watchers === null && current !== undefined && current.data.watchers !== null) {
      // Preserve the completed DTO and TTL, but never retain a contradicted path-to-ID mapping.
      if (removed) {
        epoch += 1;
        stamp.epoch = epoch;
      }
      return;
    }
    removeEntry(repository.id);
    const data = Object.freeze({ ...repository, owner: Object.freeze({ ...repository.owner }) });
    const time = now();
    entries.set(data.id, Object.freeze({ data, expiresAt: time + ttl }));
    entryOrders.set(data.id, stamp.order);
    for (const alias of paths) {
      aliases.set(alias, data.id);
      aliasOrders.set(alias, stamp.order);
    }
    while (entries.size > maxEntries) {
      const oldest = entries.keys().next().value;
      if (oldest === undefined) break;
      removeEntry(oldest);
      removed = true;
    }
    while (aliases.size > maxAliases) {
      const oldest = aliases.keys().next().value;
      if (oldest === undefined) break;
      aliases.delete(oldest);
      aliasOrders.delete(oldest);
      removed = true;
    }
    // Conservative global invalidation also suppresses unrelated older pending writes.
    if (removed) {
      epoch += 1;
      stamp.epoch = epoch;
    }
  }

  function forget(alias: string, stamp: ReturnType<typeof begin>) {
    const id = aliases.get(alias);
    if (
      (aliasOrders.get(alias) ?? 0) > stamp.order ||
      (id !== undefined && (entryOrders.get(id) ?? 0) > stamp.order)
    )
      return;
    if (id !== undefined) removeEntry(id);
    epoch += 1;
  }

  function seed(repositories: readonly RepositoryDTO[], stamp: ReturnType<typeof begin>) {
    if (stamp.epoch !== epoch) return;
    prune();
    for (const repository of repositories) save(repository, null, stamp);
  }

  return {
    async searchRepositories(query: Parameters<typeof transport.searchRepositories>[0]) {
      const stamp = begin();
      return dependencies.searchRepositories(query, (repositories) => seed(repositories, stamp));
    },
    async searchOwnerRepositories(query: Parameters<typeof transport.searchOwnerRepositories>[0]) {
      const stamp = begin();
      return dependencies.searchOwnerRepositories(query, (repositories) =>
        seed(repositories, stamp),
      );
    },
    openRepositorySession(target: RepositoryTarget) {
      prune();
      if (parseRepositoryTarget(target.owner, target.repo) === null) {
        return {
          snapshot: null,
          detailPromise: Promise.resolve<RepositoryResult>({
            kind: "failure",
            reason: "invalid-target",
          }),
        };
      }
      const alias = path(target);
      const snapshot = read(alias);
      if (snapshot !== null && snapshot.watchers !== null) {
        return {
          snapshot,
          detailPromise: Promise.resolve<RepositoryResult>({
            kind: "success",
            repository: snapshot,
          }),
        };
      }
      const pending = inFlight.get(alias);
      if (pending !== undefined) return { snapshot, detailPromise: pending };
      if (inFlight.size >= maxInFlight) {
        return {
          snapshot,
          detailPromise: Promise.resolve<RepositoryResult>({
            kind: "failure",
            reason: "unavailable",
          }),
        };
      }
      const stamp = begin();
      const detailPromise = Promise.resolve()
        .then(() => dependencies.getRepository(target))
        .then((result) => {
          if (result.kind === "success") save(result.repository, alias, stamp);
          else if (result.reason === "not-found") forget(alias, stamp);
          return result;
        })
        .finally(() => {
          if (inFlight.get(alias) === detailPromise) inFlight.delete(alias);
        });
      inFlight.set(alias, detailPromise);
      return { snapshot, detailPromise };
    },
  };
}
