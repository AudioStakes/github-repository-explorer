import { describe, expect, test } from "vitest";
import { classifyFailure } from "./github-failure-policy";

const now = Date.UTC(2026, 0, 1);

describe("safe failure classification", () => {
  test.each([
    { status: 401, reason: "permission" },
    { status: 403, reason: "permission" },
    { status: 422, reason: "invalid-query" },
    { status: 404, reason: "unavailable" },
    { status: 503, reason: "unavailable" },
    { status: 0, reason: "unavailable" },
  ])("classifies a search HTTP $status as $reason", ({ status, reason }) => {
    expect(classifyFailure({ status }, false, now, "search")).toEqual({
      kind: "failure",
      reason,
    });
  });

  test("reserves not-found for detail requests", () => {
    expect(classifyFailure({ status: 404 }, false, now, "detail")).toEqual({
      kind: "failure",
      reason: "not-found",
    });
  });

  test("uses the aborted signal before SDK status or exception shape", () => {
    expect(classifyFailure(new Error("untrusted timeout message"), true, now, "detail")).toEqual({
      kind: "failure",
      reason: "timeout",
    });
    expect(classifyFailure({ status: 500, name: "TimeoutError" }, false, now, "search")).toEqual({
      kind: "failure",
      reason: "unavailable",
    });
  });

  test.each([new Error("unexpected"), new TypeError("invalid state"), { status: "503" }])(
    "propagates an exception without a known SDK status: %s",
    (error) => {
      expect(() => classifyFailure(error, false, now, "search")).toThrow();
      try {
        classifyFailure(error, false, now, "search");
      } catch (thrown: unknown) {
        expect(thrown).toBe(error);
      }
    },
  );

  test("does not expose raw response content in the failure result", () => {
    expect(
      classifyFailure(
        { status: 403, response: { data: { message: "private diagnostic" }, headers: {} } },
        false,
        now,
        "search",
      ),
    ).toEqual({ kind: "failure", reason: "permission" });
  });
});

describe("rate-limit evidence and retry time", () => {
  test("uses the longest primary wait and gives primary evidence priority", () => {
    const error = {
      status: 403,
      response: {
        headers: {
          date: new Date(now).toUTCString(),
          "x-ratelimit-remaining": " 0 ",
          "x-ratelimit-reset": String(now / 1000 + 30),
          "retry-after": "10",
        },
        data: { message: "Secondary rate limit exceeded" },
      },
    };
    expect(classifyFailure(error, false, now, "search")).toEqual({
      kind: "failure",
      reason: "rate-limit",
      rateLimit: "primary",
      retryAfterSeconds: 30,
      retryAt: now + 30_000,
    });
  });

  test("waits at least the selected 60 seconds for secondary limits without retry-after", () => {
    expect(
      classifyFailure(
        { status: 403, response: { data: { message: "Secondary rate limit exceeded" } } },
        false,
        now,
        "detail",
      ),
    ).toEqual({
      kind: "failure",
      reason: "rate-limit",
      rateLimit: "secondary",
      retryAfterSeconds: 60,
      retryAt: now + 60_000,
    });
  });

  test("does not infer a primary cause from 429 without remaining evidence", () => {
    expect(classifyFailure({ status: 429 }, false, now, "search")).toEqual({
      kind: "failure",
      reason: "rate-limit",
      rateLimit: "unknown",
    });
  });

  test("uses upstream date for an HTTP-date retry value despite client clock skew", () => {
    expect(
      classifyFailure(
        {
          status: 429,
          response: {
            headers: {
              date: new Date(now + 86_400_000).toUTCString(),
              "retry-after": new Date(now + 86_410_000).toUTCString(),
            },
          },
        },
        false,
        now,
        "search",
      ),
    ).toEqual({
      kind: "failure",
      reason: "rate-limit",
      rateLimit: "unknown",
      retryAfterSeconds: 10,
      retryAt: now + 10_000,
    });
  });

  test.each([
    { headers: { "retry-after": "0" } },
    { headers: { "retry-after": new Date(now - 1000).toUTCString() } },
    {
      headers: {
        "x-ratelimit-remaining": "0",
        "x-ratelimit-reset": String(now / 1000 - 1),
      },
    },
  ])("allows a completed wait without producing a negative delay: $headers", ({ headers }) => {
    expect(
      classifyFailure({ status: 429, response: { headers } }, false, now, "search"),
    ).toMatchObject({
      retryAfterSeconds: 0,
      retryAt: now,
    });
  });

  test.each(["", "-1", "1.5", "1e3", "0x10", "NaN", "Infinity", "not a date", "9007199254740991"])(
    "ignores invalid or overflowing wait headers: %s",
    (value) => {
      expect(
        classifyFailure(
          {
            status: 429,
            response: { headers: { "retry-after": value, "x-ratelimit-reset": value } },
          },
          false,
          now,
          "search",
        ),
      ).toEqual({ kind: "failure", reason: "rate-limit", rateLimit: "unknown" });
    },
  );

  test("ignores a non-string remaining header and malformed upstream date", () => {
    expect(
      classifyFailure(
        {
          status: 403,
          response: {
            headers: { "x-ratelimit-remaining": 0, date: "invalid", "retry-after": "2" },
          },
        },
        false,
        now,
        "search",
      ),
    ).toEqual({
      kind: "failure",
      reason: "permission",
      retryAfterSeconds: 2,
      retryAt: now + 2000,
    });
  });
});
