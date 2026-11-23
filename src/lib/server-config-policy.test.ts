import { describe, expect, test } from "vitest";
import { parseServerConfig } from "./server-config-policy";

describe("deployment and credential policy", () => {
  test.each([
    { deployment: undefined, token: undefined, expected: { deployment: "local" } },
    { deployment: "local", token: "", expected: { deployment: "local", token: undefined } },
    {
      deployment: "local",
      token: "development-token",
      expected: { deployment: "local", token: "development-token" },
    },
    {
      deployment: "public",
      token: "public-token",
      expected: { deployment: "public", token: "public-token" },
    },
  ])("accepts $deployment with its credential policy", ({ deployment, token, expected }) => {
    const result = parseServerConfig({ deployment, token });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toEqual(expected);
  });

  test.each([undefined, ""])("requires a token for public deployment: %s", (token) => {
    expect(parseServerConfig({ deployment: "public", token }).success).toBe(false);
  });

  test.each(["", "production", "PUBLIC", null, 1, true])(
    "rejects an unsupported deployment instead of treating it as local: %s",
    (deployment) => {
      expect(parseServerConfig({ deployment, token: "valid-token" }).success).toBe(false);
    },
  );

  test.each([" token", "token ", "a b", "a\tb", "a\nb", "a\u00a0b", null, 123])(
    "rejects a malformed supplied credential: %s",
    (token) => {
      expect(parseServerConfig({ deployment: "local", token }).success).toBe(false);
    },
  );

  test("validates without modifying the selected environment values", () => {
    const values = { deployment: "local", token: "" };
    parseServerConfig(values);
    expect(values).toEqual({ deployment: "local", token: "" });
  });
});
