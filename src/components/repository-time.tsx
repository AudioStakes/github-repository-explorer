import { io } from "next/cache";
import type { ReactNode } from "react";
import { RepositoryTimeProvider } from "./repository-updated-time";

async function readTime() {
  await io();
  return Date.now();
}

export async function RepositoryTime({ children }: { children: ReactNode }) {
  const initialNow = await readTime();
  return <RepositoryTimeProvider initialNow={initialNow}>{children}</RepositoryTimeProvider>;
}
