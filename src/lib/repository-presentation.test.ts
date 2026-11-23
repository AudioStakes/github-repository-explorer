import { describe, expect, it } from "vitest";
import { formatCompactCount } from "./repository-presentation";

describe("compact repository counts", () => {
  it.each([
    [0, "0"],
    [999, "999"],
    [1_000, "1k"],
    [1_049, "1k"],
    [1_050, "1.1k"],
    [1_234, "1.2k"],
    [99_950, "100k"],
    [100_000, "100k"],
    [123_456, "123k"],
    [999_500, "1000k"],
    [1_000_000, "1m"],
    [1_234_567, "1.2m"],
    [1_234_567_890, "1.2b"],
  ])("formats %i as %s with the selected Primer precision", (count, expected) => {
    expect(formatCompactCount(count)).toBe(expected);
  });
});
