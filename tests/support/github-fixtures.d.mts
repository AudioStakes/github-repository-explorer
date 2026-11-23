import type { Buffer } from "node:buffer";

export const avatarPNG: Buffer;

export type FixtureOwner = {
  login: string;
  avatar_url: string;
};

export type RepositoryFixture = {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  owner: FixtureOwner | null;
  language: string | null;
  pushed_at: string;
  description: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  subscribers_count: number;
};

export type RepositoryOptions = Omit<Partial<RepositoryFixture>, "owner"> & {
  owner?: string | FixtureOwner | null;
} & Record<string, unknown>;

export function repository(options?: RepositoryOptions): RepositoryFixture;

export function searchResult(options?: {
  items?: unknown[];
  total_count?: number;
  incomplete_results?: boolean;
}): { total_count: number; incomplete_results: boolean; items: unknown[] };
