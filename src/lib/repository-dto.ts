export type RepositoryDTO = Readonly<{
  id: number;
  name: string;
  fullName: string;
  owner: Readonly<{ login: string; avatarUrl: string }>;
  language: string | null;
  pushedAt: string;
  description: string | null;
  stars: number;
  forks: number;
  openIssues: number;
  watchers: number | null;
}>;

export type RepositoryCacheEntry = Readonly<{
  data: RepositoryDTO;
  expiresAt: number;
}>;
