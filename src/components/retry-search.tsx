"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";

type RetrySearchProps = { retryAfterSeconds?: number; retryAt?: number };

export function RetrySearch({ retryAfterSeconds = 0, retryAt }: RetrySearchProps) {
  // A new upstream failure starts a new wait even when its duration is unchanged.
  return <RetryButton key={retryAt ?? 0} retryAfterSeconds={retryAfterSeconds} />;
}

function RetryButton({ retryAfterSeconds }: { retryAfterSeconds: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [remaining, setRemaining] = useState(retryAfterSeconds);
  const deadline = useRef<number | null>(null);

  useEffect(() => {
    if (retryAfterSeconds <= 0) return;
    deadline.current ??= performance.now() + retryAfterSeconds * 1000;
    function updateRemaining() {
      const until = deadline.current;
      if (until !== null) {
        const next = Math.max(0, Math.ceil((until - performance.now()) / 1000));
        setRemaining(next);
        if (next === 0) window.clearInterval(timer);
      }
    }
    const timer = window.setInterval(updateRemaining, 250);
    updateRemaining();
    return () => {
      window.clearInterval(timer);
    };
  }, [retryAfterSeconds]);

  return (
    <Button
      variant="outline"
      type="button"
      disabled={pending || remaining > 0}
      onClick={() => {
        if (remaining === 0)
          startTransition(() => {
            router.refresh();
          });
      }}
    >
      {remaining > 0 ? (
        <>
          再試行までお待ちください<span aria-hidden="true">（{remaining}秒）</span>
        </>
      ) : pending ? (
        "再試行中…"
      ) : (
        "再読み込みして再試行"
      )}
    </Button>
  );
}
