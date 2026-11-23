import "server-only";
import {
  searchOwnerRepositories as fetchOwnerRepositories,
  searchRepositories as fetchRepositories,
  getRepository,
} from "./github";
import type { OwnerQuery } from "./owner";
import type { RepositoryTarget } from "./repository";
import { createRepositoryDataStore } from "./repository-cache";
import type { SearchQuery } from "./search";

const storeKey = Symbol.for("github-repo-search.repository-data.api-2026-03-10.dto-v2");
const testEpochKey = Symbol.for("github-repo-search.repository-cache-test-epoch");
const runtime = globalThis as typeof globalThis & {
  [storeKey]?: { store: ReturnType<typeof createRepositoryDataStore>; testEpoch: unknown };
  [testEpochKey]?: unknown;
};

function store() {
  // Only the isolated test preload can advance this generation; there is no app endpoint.
  const testEpoch =
    process.env["APP_DEPLOYMENT"] === "local" && process.env["E2E_MOCKS"] === "1"
      ? runtime[testEpochKey]
      : undefined;
  let shared = runtime[storeKey];
  if (shared === undefined || shared.testEpoch !== testEpoch) {
    shared = {
      store: createRepositoryDataStore({
        getRepository,
        searchRepositories: fetchRepositories,
        searchOwnerRepositories: fetchOwnerRepositories,
      }),
      testEpoch,
    };
    runtime[storeKey] = shared;
  }
  return shared.store;
}

export function searchRepositories(query: SearchQuery) {
  return store().searchRepositories(query);
}

export function searchOwnerRepositories(query: OwnerQuery) {
  return store().searchOwnerRepositories(query);
}

export function openRepositorySession(target: RepositoryTarget) {
  return store().openRepositorySession(target);
}
