import AxeBuilder from "@axe-core/playwright";
import {
  bounds,
  configure,
  detailRoute,
  expect,
  input,
  metric,
  noOverflow,
  pending,
  release,
  repo,
  row,
  searchRoute,
  sort,
  state,
  submit,
  test,
} from "./support";

const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test("代表画面のaxe、狭幅、motion、forced-colorsと日時更新", async ({
  page,
  request,
}, testInfo) => {
  async function auditState(name: string, waiting = false) {
    const builder = new AxeBuilder({ page });
    // 初期ローディング中はh1の存在を要求せず、WCAGのルールを検査する。
    if (waiting) builder.withTags(wcagTags);
    const result = await builder.analyze();
    await testInfo.attach(`axe-${name}`, {
      body: JSON.stringify(
        {
          scope: waiting ? "WCAG tags for initial waiting" : "default rules",
          tags: waiting ? wcagTags : "default",
          violations: result.violations,
          incomplete: result.incomplete,
        },
        null,
        2,
      ),
      contentType: "application/json",
    });
    expect(result.violations).toEqual([]);
  }
  const longName = "a-long-repository-name-".repeat(8);
  const updated = new Date(Date.now() - 30_000).toISOString();
  const target = repo(200, longName, "atlas", {
    pushed_at: updated,
    description: "説明😀".repeat(100),
  });
  await configure(request, [
    searchRoute("responsive", [target]),
    searchRoute("user:atlas fork:true", [target]),
    detailRoute("atlas", longName, [{ body: target }]),
    searchRoute("waiting", [repo(201, "ready")], { hold: "waiting" }),
  ]);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce", forcedColors: "active" });
  await page.clock.install();
  await page.goto("/");
  await expect(input(page)).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "メインコンテンツへ" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL((url) => url.hash === "#main-content");
  await page.keyboard.press("Tab");
  await expect(input(page)).toBeFocused();
  await expect(input(page)).toHaveAttribute("placeholder", "リポジトリを検索…");
  const searchIcon = page.getByRole("search").locator('svg[aria-hidden="true"]');
  await expect(searchIcon).toBeVisible();
  const iconEdge = await bounds(searchIcon);
  const emptyInputEdge = await bounds(input(page));
  expect(iconEdge.x + iconEdge.width).toBeLessThanOrEqual(emptyInputEdge.x);
  await page.getByRole("button", { name: "検索", exact: true }).focus();
  await searchIcon.click();
  await expect(input(page)).toBeFocused();
  await submit(page, "responsive");
  await expect(row(page, `atlas/${longName}`)).toBeVisible();
  await noOverflow(page);
  const formEdge = await bounds(page.getByRole("search"));
  const rowEdge = await bounds(row(page, `atlas/${longName}`));
  const brandEdge = await bounds(
    page.getByRole("link", { name: "GitHub Repo Search", exact: true }),
  );
  const inputEdge = await bounds(page.getByRole("search").locator('[data-slot="input-group"]'));
  const submitEdge = await bounds(page.getByRole("button", { name: "検索", exact: true }));
  expect(formEdge.x).toBeCloseTo(rowEdge.x, 0);
  expect(formEdge.width).toBeCloseTo(rowEdge.width, 0);
  expect(brandEdge.x).toBeCloseTo(rowEdge.x, 0);
  expect(Math.abs(inputEdge.x - rowEdge.x)).toBeLessThan(3);
  expect(Math.abs(submitEdge.x + submitEdge.width - rowEdge.x - rowEdge.width)).toBeLessThan(3);
  expect(submitEdge.x).toBeGreaterThan(inputEdge.x + inputEdge.width);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("font-weight", "400");
  await auditState("search");
  await page.getByRole("button", { name: "検索語を消す" }).focus();
  await expect(page.getByRole("button", { name: "検索語を消す" })).toBeFocused();
  await expect(page.getByRole("button", { name: "検索語を消す" })).not.toHaveCSS(
    "outline-style",
    "none",
  );
  await page.getByRole("button", { name: "検索", exact: true }).focus();
  await expect(page.getByRole("button", { name: "検索", exact: true })).toBeFocused();
  await expect(page.getByRole("button", { name: "検索", exact: true })).not.toHaveCSS(
    "outline-style",
    "none",
  );
  await page.emulateMedia({ forcedColors: "none" });
  const time = row(page, `atlas/${longName}`).locator("time");
  const originalTime = await time.textContent();
  const requestCount = (await state(request)).requests.length;
  await page.clock.runFor(120_000);
  await expect(time).not.toHaveText(originalTime ?? "");
  expect((await state(request)).requests).toHaveLength(requestCount);
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 812 });
    await noOverflow(page);
    await expect(sort(page)).toBeVisible();
  }
  await row(page, `atlas/${longName}`).click();
  await expect(page.getByRole("article")).toBeVisible();
  await metric(page, "Watcher", "8");
  await expect(page).toHaveTitle(`atlas/${longName} | GitHub Repo Search`);
  const wideMetrics = await Promise.all(
    Array.from({ length: 4 }, (_, index) => bounds(page.getByRole("term").nth(index))),
  );
  expect(
    Math.max(...wideMetrics.map((box) => box.y)) - Math.min(...wideMetrics.map((box) => box.y)),
  ).toBeLessThan(2);
  expect(wideMetrics.map((box) => box.x)).toEqual(
    wideMetrics.map((box) => box.x).sort((left, right) => left - right),
  );
  await page.setViewportSize({ width: 320, height: 812 });
  await noOverflow(page);
  await expect(page.getByRole("term")).toHaveCount(4);
  const first = await bounds(page.getByRole("term").nth(0));
  const second = await bounds(page.getByRole("term").nth(1));
  const third = await bounds(page.getByRole("term").nth(2));
  const fourth = await bounds(page.getByRole("term").nth(3));
  const centerX = (box: { x: number; width: number }) => box.x + box.width / 2;
  expect(centerX(second) - centerX(first)).toBeGreaterThan(10);
  expect(Math.abs(centerX(first) - centerX(third))).toBeLessThan(2);
  expect(Math.abs(centerX(second) - centerX(fourth))).toBeLessThan(2);
  expect(Math.min(first.y + first.height, second.y + second.height)).toBeGreaterThan(
    Math.max(first.y, second.y),
  );
  expect(Math.min(third.y + third.height, fourth.y + fourth.height)).toBeGreaterThan(
    Math.max(third.y, fourth.y),
  );
  expect(Math.min(third.y, fourth.y)).toBeGreaterThan(
    Math.max(first.y + first.height, second.y + second.height),
  );
  await auditState("detail");
  await page
    .getByRole("navigation", { name: "パンくず" })
    .getByRole("link", { name: "atlas", exact: true })
    .click();
  await expect(input(page)).toHaveCount(0);
  await expect(row(page, `atlas/${longName}`)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("atlasのリポジトリ");
  await noOverflow(page);
  await auditState("owner");
  await page.getByRole("link", { name: "GitHub Repo Search", exact: true }).click();
  await submit(page, "waiting");
  await pending(request, "waiting");
  await expect(page.getByRole("status").filter({ hasText: "検索中" })).toBeVisible();
  await expect(input(page)).toBeEditable();
  await expect(page.getByRole("region", { name: "検索結果" })).toHaveAttribute("aria-busy", "true");
  await auditState("waiting", true);
  await release(request, "waiting");
  await expect(row(page, "atlas/ready")).toBeVisible();
});
