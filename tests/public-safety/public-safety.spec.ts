import { spawnSync } from "node:child_process";
import { glob, readFile } from "node:fs/promises";
import { createConnection } from "node:net";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const evidence = "artifacts/verification/public-safety";
const token = "invalid-public-safety-token-sentinel";
const body = "PUBLIC_SAFETY_PRIVATE_BODY_SENTINEL";
const query = "private-query-sentinel";
const missing = `http://127.0.0.1:4497/search?q=${query}&scenario=results`;
const diagnostic = `http://127.0.0.1:4499/search?q=${query}`;

function absent(value: string, sentinels = [token, body]) {
  for (const sentinel of sentinels) expect(value).not.toContain(sentinel);
}

test("mock preload requires explicit local deployment and opt-in", () => {
  for (const [deployment, flag, allowed] of [
    ["public", "1", false],
    ["", "1", false],
    ["typo", "1", false],
    ["local", "", false],
    ["local", "1", true],
  ] as const) {
    const result = spawnSync(
      process.execPath,
      ["--import", "./tests/mocks/server.mjs", "--eval", "process.exit(0)"],
      {
        env: {
          ...process.env,
          APP_DEPLOYMENT: deployment,
          E2E_MOCKS: flag,
          GITHUB_MOCK_CONTROL_PORT: "4498",
          NODE_OPTIONS: "",
        },
        encoding: "utf8",
        timeout: 10_000,
      },
    );
    expect(result.error).toBeUndefined();
    if (allowed) expect(result.status).toBe(0);
    else {
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain(
        "GitHub mock preload requires E2E_MOCKS=1 and APP_DEPLOYMENT=local",
      );
    }
  }
});

test("public runtime rejects missing credentials and forged fixture selectors", async ({
  page,
  request,
}) => {
  await page.goto(missing, { waitUntil: "domcontentloaded" });
  await expect(page.getByText(/取得に必要なサーバー設定を確認できませんでした/)).toBeVisible();
  const forged = await request.get(missing, {
    headers: { "x-e2e-key": "local-only", "x-e2e-scenario": "results" },
  });
  expect(await forged.text()).toContain("サーバー設定を確認できませんでした");
  const logs = await readFile(`${evidence}/missing-token.log`, "utf8");
  expect(logs).toContain('"reason":"configuration"');
  absent(logs, [token, body, query]);
  const controlListening = await new Promise<boolean>((resolve) => {
    const socket = createConnection({ host: "127.0.0.1", port: 4498 });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });
  expect(controlListening).toBe(false);
});

test("public assets and failure responses keep credentials and upstream bodies private", async ({
  page,
  request,
}) => {
  let files = 0;
  for await (const file of glob(".next/static/**/*", { withFileTypes: true })) {
    if (!file.isFile()) continue;
    absent(await readFile(join(file.parentPath, file.name), "utf8"));
    files++;
  }
  expect(files).toBeGreaterThan(0);
  const clientErrors: string[] = [];
  page.on("pageerror", (error) => clientErrors.push(error.message));
  await page.goto(diagnostic, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "検索できませんでした" })).toBeVisible();
  absent(await page.content());
  const retry = page.getByRole("button", { name: "再読み込みして再試行", exact: true });
  await retry.click();
  await expect
    .poll(
      async () =>
        (await readFile(`${evidence}/upstream-requests.txt`, "utf8")).trim().split("\n").length,
    )
    .toBe(2);
  await expect(retry).toBeEnabled();
  absent(await page.content());
  absent(JSON.stringify(clientErrors));
  for (const [headers, contentType] of [
    [{}, /^text\/html(?:;|$)/u],
    [{ RSC: "1" }, /^text\/x-component(?:;|$)/u],
  ] as const) {
    const response = await request.get(diagnostic, { headers });
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toMatch(contentType);
    absent(await response.text());
  }
  for (const url of [
    "https://example.invalid/avatar.png",
    "https://avatars.githubusercontent.com/not-allowed/avatar.png",
    "http://avatars.githubusercontent.com/u/1",
  ]) {
    const image = await request.get(
      `http://127.0.0.1:4499/_next/image?url=${encodeURIComponent(url)}&w=64&q=75`,
    );
    expect(image.status()).toBe(400);
  }
  absent(await readFile(`${evidence}/diagnostic.log`, "utf8"), [token, body, query]);
  expect(await readFile(`${evidence}/unexpected-network.txt`, "utf8")).toBe("");
});
