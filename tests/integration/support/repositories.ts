import type { RepositoryDTO } from "@/lib/repository-dto";
import { repository } from "../../support/github-fixtures.mjs";

// GitHub wire data intentionally differs from the application DTO.
export function githubRepository(overrides: Record<string, unknown> = {}) {
  return {
    ...repository({
      id: 17,
      owner: "Octo",
      name: "sample",
      pushed_at: "2026-10-25T12:30:00Z",
      description: "A public repository",
      stargazers_count: 23,
      forks_count: 5,
      open_issues_count: 8,
      subscribers_count: 2,
      watchers_count: 987,
      html_url: "https://github.com/Octo/sample",
      unused_secret: "must-not-enter-the-dto",
    }),
    // Malformed wire values must survive fixture defaults.
    ...overrides,
  };
}

export function repositoryDTO(overrides: Partial<RepositoryDTO> = {}): RepositoryDTO {
  return {
    id: 17,
    name: "sample",
    fullName: "Octo/sample",
    owner: { login: "Octo", avatarUrl: "https://avatars.githubusercontent.com/u/17?v=4" },
    language: "TypeScript",
    pushedAt: "2026-10-25T12:30:00Z",
    description: "A public repository",
    stars: 23,
    forks: 5,
    openIssues: 8,
    watchers: 2,
    ...overrides,
  };
}
