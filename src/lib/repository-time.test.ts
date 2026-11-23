import { describe, expect, it } from "vitest";
import { formatExactRepositoryTime, formatRelativeRepositoryTime } from "./repository-time";

describe("exact repository timestamps", () => {
  it.each([
    ["2026-10-26T00:00:00Z", "2026/10/26 09:00 JST"],
    ["2025-12-31T15:00:00Z", "2026/01/01 00:00 JST"],
  ])("shows %s as a precise Japanese date in JST", (timestamp, expected) => {
    expect(formatExactRepositoryTime(timestamp)).toBe(expected);
  });

  it.each([null, "not-a-date"])("has no exact timestamp for %j", (timestamp) => {
    expect(formatExactRepositoryTime(timestamp)).toBeNull();
  });
});

describe("relative repository timestamps", () => {
  const now = Date.parse("2026-10-26T00:00:00Z");

  it.each([
    ["2026-10-25T23:59:01Z", "たった今更新"],
    ["2026-10-25T23:59:00Z", "1分前に更新"],
    ["2026-10-25T23:00:01Z", "59分前に更新"],
    ["2026-10-25T23:00:00Z", "1時間前に更新"],
    ["2026-10-25T00:00:01Z", "23時間前に更新"],
    ["2026-10-25T00:00:00Z", "1日前に更新"],
    ["2026-09-26T00:00:01Z", "29日前に更新"],
    ["2026-09-26T00:00:00Z", "1か月前に更新"],
    ["2025-10-26T00:00:01Z", "12か月前に更新"],
    ["2025-10-26T00:00:00Z", "1年前に更新"],
  ])("shows %s relative to the supplied display time as %s", (timestamp, expected) => {
    expect(formatRelativeRepositoryTime(timestamp, now)).toBe(expected);
  });

  it("uses the precise date for a future timestamp instead of claiming a past update", () => {
    expect(formatRelativeRepositoryTime("2026-10-26T00:00:01Z", now)).toBe(
      "2026/10/26 09:00 JSTに更新",
    );
  });

  it.each([null, "not-a-date"])("reports unavailable update information for %j", (timestamp) => {
    expect(formatRelativeRepositoryTime(timestamp, now)).toBe("更新日時：情報なし");
  });
});
