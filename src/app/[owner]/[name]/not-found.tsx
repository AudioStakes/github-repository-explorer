import { Suspense } from "react";
import { RepositoryMissing } from "@/components/repository-missing";
import { RepositoryMissingContext } from "@/components/repository-missing-context";

export default function RepositoryNotFound() {
  return (
    <main id="main-content">
      <Suspense fallback={<RepositoryMissing recoveryHref="/" />}>
        <RepositoryMissingContext />
      </Suspense>
    </main>
  );
}
