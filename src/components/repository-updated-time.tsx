"use client";

import { createContext, type ReactNode, useContext, useEffect, useId, useState } from "react";
import { formatExactRepositoryTime, formatRelativeRepositoryTime } from "@/lib/repository-time";

const TimeContext = createContext<number | null>(null);

export function RepositoryTimeProvider({
  initialNow,
  children,
}: {
  initialNow: number;
  children: ReactNode;
}) {
  const [now, setNow] = useState(initialNow);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const initialUpdate = window.setTimeout(update, 0);
    const interval = window.setInterval(update, 60_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") update();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearTimeout(initialUpdate);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);
  return <TimeContext value={now}>{children}</TimeContext>;
}

export function RepositoryUpdatedTime({ value }: { value: string | null }) {
  const now = useContext(TimeContext);
  const exactId = useId();
  const exact = formatExactRepositoryTime(value);
  if (value === null || exact === null || now === null)
    return <span data-repository-updated>更新日時：情報なし</span>;
  return (
    <>
      <time data-repository-updated dateTime={value} title={exact} aria-describedby={exactId}>
        {formatRelativeRepositoryTime(value, now)}
      </time>
      <span id={exactId} className="sr-only">
        {exact}
      </span>
    </>
  );
}
