const exactFormatter = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const relativeFormatter = new Intl.RelativeTimeFormat("ja-JP", { numeric: "always" });

export function formatExactRepositoryTime(value: string | null): string | null {
  const timestamp = value === null ? Number.NaN : Date.parse(value);
  return Number.isFinite(timestamp) ? `${exactFormatter.format(timestamp)} JST` : null;
}

export function formatRelativeRepositoryTime(value: string | null, now: number): string {
  const exact = formatExactRepositoryTime(value);
  if (value === null || exact === null || !Number.isFinite(now)) return "更新日時：情報なし";
  const seconds = (now - Date.parse(value)) / 1_000;
  if (seconds < 0) return `${exact}に更新`;
  if (seconds < 60) return "たった今更新";
  const units: ReadonlyArray<[Intl.RelativeTimeFormatUnit, number]> = [
    ["year", 365 * 86_400],
    ["month", 30 * 86_400],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  const [unit, size] = units.find(([, size]) => seconds >= size) ?? ["minute", 60];
  return `${relativeFormatter.format(-Math.floor(seconds / size), unit).replace(/\s/g, "")}に更新`;
}
