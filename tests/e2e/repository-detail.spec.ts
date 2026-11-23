import {
  configure,
  detailRoute,
  expect,
  metric,
  pending,
  release,
  repo,
  row,
  searchRoute,
  state,
  test,
} from "./support";

test("直接詳細の7項目、説明、正確日時と安全な文脈", async ({ page, request }) => {
  const pushedAt = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
  const target = repo(40, "demo_repo.v2", "beacon", {
    language: null,
    stargazers_count: 123456,
    subscribers_count: 0,
    forks_count: 0,
    open_issues_count: 27,
    has_issues: false,
    pushed_at: pushedAt,
    updated_at: "2000-01-01T00:00:00Z",
    description: '<script>alert("not HTML")</script> 正しい説明',
  });
  await configure(request, [
    detailRoute("beacon", "demo_repo.v2", [{ body: target, hold: "direct-detail" }]),
    detailRoute("search", "search", [{ body: repo(41, "search", "search") }]),
  ]);
  await page.goto("/beacon/demo_repo.v2?from=https%3A%2F%2Fevil.example&q=ignored", {
    waitUntil: "commit",
  });
  await pending(request, "direct-detail");
  await expect(
    page.getByRole("heading", { name: "リポジトリの情報を読み込んでいます", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "検索画面へ戻る", exact: true })).toHaveAttribute(
    "href",
    "/",
  );
  await release(request, "direct-detail");
  await expect(page.getByRole("heading", { name: "demo_repo.v2", exact: true })).toBeVisible();
  await expect(page).toHaveTitle("beacon/demo_repo.v2 | GitHub Repo Search");
  await expect(page.getByRole("img", { name: "beaconのアバター" })).toBeVisible();
  await expect(page.getByRole("article").getByText("情報なし", { exact: true })).toBeVisible();
  await metric(page, "Star", "123,456");
  await metric(page, "Watcher", "0");
  await metric(page, "Fork", "0");
  await metric(page, "Open issues（PRを含む）", "27");
  await expect(
    page.getByRole("article").getByText(target.description ?? "", { exact: true }),
  ).toBeVisible();
  const time = page.getByRole("article").locator("time");
  await expect(time).toHaveAttribute("datetime", pushedAt);
  await expect(time).toHaveText(/3時間前に更新/);
  await expect(time).toHaveAttribute("title", /JST$/);
  await expect(time).toHaveAccessibleDescription(/JST$/);
  await expect(time).not.toHaveAttribute("tabindex");
  await expect(page.getByRole("link", { name: /検索結果へ戻る|GitHubで開く|コピー/ })).toHaveCount(
    0,
  );
  await page.reload();
  await metric(page, "Watcher", "0");
  await expect(
    page.getByRole("navigation", { name: "パンくず" }).locator('[aria-current="page"]'),
  ).toHaveText("demo_repo.v2");
  await page.goto("/search/search");
  await expect(page.getByRole("heading", { name: "search", exact: true })).toBeVisible();
  await expect(page).toHaveTitle("search/search | GitHub Repo Search");
  await expect(page.getByRole("searchbox")).toHaveCount(0);
});

test("部分Watcherから全項目更新、focusと期限内再訪", async ({ page, request }) => {
  const seed = repo(50, "stream", "atlas", { stargazers_count: 10, description: "検索時の説明" });
  const complete = repo(50, "stream", "atlas", {
    stargazers_count: 20,
    subscribers_count: 0,
    description: "詳細時の説明",
  });
  await configure(request, [
    searchRoute("seed", [seed]),
    searchRoute("user:atlas fork:true", [seed]),
    detailRoute("atlas", "stream", [{ body: complete, hold: "detail" }]),
  ]);
  await page.goto("/search?q=seed");
  await row(page, "atlas/stream").click();
  await pending(request, "detail");
  await expect(page.getByRole("heading", { name: "stream", exact: true })).toBeVisible();
  await expect(page).toHaveTitle("atlas/stream | GitHub Repo Search");
  const loading = page.getByRole("status", { name: "Watcher数を読み込んでいます" });
  await expect(loading).toBeVisible();
  await expect(loading).toHaveText("");
  await expect(loading).toHaveCSS("animation-name", "spin");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(loading).toHaveCSS("animation-name", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await metric(page, "Star", "10");
  await expect(page.getByText("検索時の説明", { exact: true })).toBeVisible();
  const owner = page
    .getByRole("navigation", { name: "パンくず" })
    .getByRole("link", { name: "atlas", exact: true });
  await owner.focus();
  await release(request, "detail");
  await metric(page, "Watcher", "0");
  await metric(page, "Star", "20");
  await expect(page.getByText("詳細時の説明", { exact: true })).toBeVisible();
  await expect(page.getByText("検索時の説明", { exact: true })).toHaveCount(0);
  await expect(owner).toBeFocused();
  const before = (await state(request)).requests.filter(
    (entry) => entry.kind === "repository",
  ).length;
  await owner.click();
  await expect(row(page, "atlas/stream")).toBeVisible();
  await row(page, "atlas/stream").click();
  await metric(page, "Watcher", "0");
  await expect(
    page.getByRole("heading", { name: "リポジトリの情報を読み込んでいます" }),
  ).toHaveCount(0);
  expect(
    (await state(request)).requests.filter((entry) => entry.kind === "repository"),
  ).toHaveLength(before);
});

test("部分Get失敗の再取得、focus回復、404と復旧先", async ({ page, request }) => {
  await page.clock.install();
  const target = repo(60, "recover", "atlas", { description: " " });
  await configure(request, [
    searchRoute("recover", [target, repo(61, "gone")], { total: 41 }),
    searchRoute("user:atlas fork:true", [target]),
    detailRoute("atlas", "recover", [
      { status: 503, body: { message: "PRIVATE_UPSTREAM_SENTINEL" } },
      { status: 429, body: { message: "PRIVATE_UPSTREAM_SENTINEL" } },
      {
        status: 429,
        body: { message: "PRIVATE_UPSTREAM_SENTINEL" },
        headers: { "retry-after": "60" },
      },
      {
        status: 429,
        body: { message: "PRIVATE_UPSTREAM_SENTINEL" },
        headers: { "retry-after": "60" },
      },
      { body: target, hold: "retry-detail" },
    ]),
    detailRoute("atlas", "gone", [{ status: 404, body: { message: "PRIVATE_UPSTREAM_SENTINEL" } }]),
  ]);
  await page.goto("/search?q=recover&page=2&sort=stars-desc");
  await row(page, "atlas/recover").click();
  const retry = page.getByRole("button", { name: "詳細情報を再取得", exact: true });
  await expect(retry).toBeVisible();
  await metric(page, "Watcher", "取得できませんでした");
  await expect(page.getByRole("article")).not.toContainText("説明文は登録されていません");
  await expect(page).toHaveTitle("atlas/recover | GitHub Repo Search");
  await expect(page.getByRole("main")).not.toContainText("PRIVATE_UPSTREAM_SENTINEL");
  await retry.click();
  await expect(page.getByRole("status")).toContainText(
    "GitHubの利用制限により、Watcher数を取得できませんでした。待機時間を確認できないため、時間をおいて再取得してください。",
  );
  await expect(retry).toHaveAttribute("aria-disabled", "false");
  await expect(page).toHaveTitle("atlas/recover | GitHub Repo Search");
  await expect(page.getByRole("main")).not.toContainText("PRIVATE_UPSTREAM_SENTINEL");
  await retry.click();
  const waiting = page.getByRole("button", { name: "再取得までお待ちください" });
  await expect(waiting).toHaveAttribute("aria-disabled", "true");
  await waiting.dispatchEvent("click");
  await page.clock.fastForward(30_000);
  await expect(waiting).toHaveAttribute("aria-disabled", "true");
  expect(
    (await state(request)).requests.filter((entry) => entry.kind === "repository"),
  ).toHaveLength(3);
  const owner = page
    .getByRole("navigation", { name: "パンくず" })
    .getByRole("link", { name: "atlas", exact: true });
  await owner.click();
  await expect(row(page, "atlas/recover")).toBeVisible();
  await page.clock.fastForward(15_000);
  await page.goBack();
  await expect(waiting).toHaveAttribute("aria-disabled", "true");
  await page.clock.fastForward(15_000);
  await expect(retry).toHaveAttribute("aria-disabled", "false");
  await owner.click();
  await expect(row(page, "atlas/recover")).toBeVisible();
  await page.goBack();
  await page.clock.fastForward(250);
  await expect(retry).toHaveAttribute("aria-disabled", "false");
  expect(
    (await state(request)).requests.filter((entry) => entry.kind === "repository"),
  ).toHaveLength(3);
  await retry.click();
  await expect(waiting).toHaveAttribute("aria-disabled", "true");
  await page.clock.fastForward(30_000);
  await expect(waiting).toHaveAttribute("aria-disabled", "true");
  expect(
    (await state(request)).requests.filter((entry) => entry.kind === "repository"),
  ).toHaveLength(4);
  await page.clock.fastForward(30_000);
  await expect(retry).toHaveAttribute("aria-disabled", "false");
  await retry.click();
  await pending(request, "retry-detail");
  await expect(page.getByRole("button", { name: "再取得中…" })).toBeFocused();
  await expect(page.getByRole("button", { name: "再取得中…" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await release(request, "retry-detail");
  await metric(page, "Watcher", "8");
  await expect(page.getByRole("heading", { name: "recover", exact: true })).toBeFocused();
  await page.goto("/atlas/gone?from=owner&page=bad&sort=stars-desc&q=ignored");
  await expect(
    page.getByRole("heading", { name: "リポジトリが見つかりません", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "検索結果へ戻る" })).toHaveAttribute(
    "href",
    "/atlas?sort=stars-desc",
  );
  await expect(page.getByRole("main")).not.toContainText("PRIVATE_UPSTREAM_SENTINEL");
  await page.goto("/atlas/gone?q=recover&sort=stars-desc&page=2");
  const recovery = page.getByRole("link", { name: "検索結果へ戻る" });
  await expect(recovery).toHaveAttribute("href", "/search?q=recover&sort=stars-desc&page=2");
  await recovery.click();
  await expect(row(page, "atlas/recover")).toBeVisible();
});
