import { Buffer } from "node:buffer";

export const avatarPNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADUlEQVQImWMISKn4DwAEYAIsgrdcEgAAAABJRU5ErkJggg==",
  "base64",
);

export function repository(options = {}) {
  const { id = 101, owner = "northstar", name = "atlas", ...overrides } = options;
  const account =
    typeof owner === "string"
      ? { login: owner, avatar_url: `https://avatars.githubusercontent.com/u/${id}?v=4` }
      : owner;
  return {
    id,
    name,
    full_name: `${account?.login ?? "missing-owner"}/${name}`,
    private: false,
    owner: account,
    language: "TypeScript",
    pushed_at: "2026-10-25T09:30:00Z",
    description: "公開リポジトリの説明です。",
    stargazers_count: 1234,
    forks_count: 56,
    open_issues_count: 7,
    subscribers_count: 8,
    ...overrides,
  };
}

export function searchResult({
  items = [],
  total_count = items.length,
  incomplete_results = false,
} = {}) {
  return { total_count, incomplete_results, items };
}
