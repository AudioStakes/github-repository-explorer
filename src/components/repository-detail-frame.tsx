"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useEffect, useRef, useState, useTransition } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ContentStack } from "./layout-composition";

export function RepositoryDetailFrame({
  children,
  complete,
  needsRetry,
  rateLimitWaitUnknown,
  retryAfterSeconds = 0,
  retryAt,
}: {
  children: ReactNode;
  complete: boolean;
  needsRetry: boolean;
  rateLimitWaitUnknown: boolean;
  retryAfterSeconds?: number;
  retryAt?: number;
}) {
  const router = useRouter();
  const frame = useRef<HTMLDivElement>(null);
  const retryFocused = useRef(false);
  const retryDeadline = useRef<{
    retryAt: number | undefined;
    duration: number;
    value: number;
  } | null>(null);
  const [pending, startTransition] = useTransition();
  const [countdown, setCountdown] = useState({
    retryAt,
    duration: retryAfterSeconds,
    remaining: retryAfterSeconds,
  });

  if (countdown.retryAt !== retryAt || countdown.duration !== retryAfterSeconds) {
    setCountdown({ retryAt, duration: retryAfterSeconds, remaining: retryAfterSeconds });
  }

  useEffect(() => {
    if (retryAfterSeconds <= 0) {
      retryDeadline.current = null;
      return;
    }
    if (
      retryDeadline.current === null ||
      retryDeadline.current.retryAt !== retryAt ||
      retryDeadline.current.duration !== retryAfterSeconds
    ) {
      // Activity reconnects effects; only a new failure should start a new wait.
      retryDeadline.current = {
        retryAt,
        duration: retryAfterSeconds,
        value: performance.now() + retryAfterSeconds * 1000,
      };
    }
    const deadline = retryDeadline.current.value;
    function updateRemaining() {
      const remaining = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
      setCountdown({ retryAt, duration: retryAfterSeconds, remaining });
      if (remaining === 0) window.clearInterval(timer);
    }
    const timer = window.setInterval(updateRemaining, 250);
    updateRemaining();
    return () => {
      window.clearInterval(timer);
    };
  }, [retryAfterSeconds, retryAt]);

  useEffect(() => {
    if (!complete || !retryFocused.current) return;
    retryFocused.current = false;
    // Removing the focused retry leaves focus on body. Do not take it from another control.
    if (document.activeElement === document.body) {
      frame.current?.querySelector<HTMLHeadingElement>("#repository-name")?.focus();
    }
  }, [complete]);

  return (
    <ContentStack asChild>
      <div ref={frame}>
        {children}
        {needsRetry && (
          <Alert>
            <AlertDescription>
              <p role="status">
                {rateLimitWaitUnknown
                  ? "GitHubの利用制限により、Watcher数を取得できませんでした。待機時間を確認できないため、時間をおいて再取得してください。"
                  : "Watcher数を取得できませんでした。詳細情報を再取得できます。"}
              </p>
              <Button
                type="button"
                aria-disabled={pending || countdown.remaining > 0}
                aria-busy={pending}
                onFocus={() => {
                  retryFocused.current = true;
                }}
                onBlur={() => {
                  retryFocused.current = false;
                }}
                onClick={() => {
                  if (!pending && countdown.remaining === 0)
                    startTransition(() => {
                      router.refresh();
                    });
                }}
              >
                {countdown.remaining > 0 ? (
                  <>
                    再取得までお待ちください
                    <span aria-hidden="true">（{countdown.remaining}秒）</span>
                  </>
                ) : pending ? (
                  "再取得中…"
                ) : (
                  "詳細情報を再取得"
                )}
              </Button>
            </AlertDescription>
          </Alert>
        )}
      </div>
    </ContentStack>
  );
}
