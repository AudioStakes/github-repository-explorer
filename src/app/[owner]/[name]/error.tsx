"use client";

import { Suspense } from "react";
import { UnexpectedFailure } from "@/components/unexpected-failure";

export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return (
    <Suspense fallback={null}>
      <UnexpectedFailure retry={retry} detail />
    </Suspense>
  );
}
