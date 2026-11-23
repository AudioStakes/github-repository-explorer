import {
  configure,
  detailRoute,
  expect,
  input,
  location,
  pending,
  release,
  repo,
  row,
  searchResult,
  searchRoute,
  sort,
  test,
} from "./support";

test("native行リンクとkeyboard、owner探索と履歴", async ({ page, context, request }) => {
  const target = repo(30, "engine", "atlas");
  await configure(request, [
    searchRoute("explore", [target], { total: 41 }),
    searchRoute("user:atlas fork:true", [target], { total: 41 }),
    detailRoute("atlas", "engine", [{ body: target }]),
  ]);
  await page.goto("/search?q=explore&sort=forks-desc&page=2");
  await expect(row(page, "atlas/engine")).toBeVisible();
  await expect(row(page, "atlas/engine")).toHaveAttribute(
    "href",
    "/atlas/engine?q=explore&sort=forks-desc&page=2",
  );
  const opened = context.waitForEvent("page");
  await row(page, "atlas/engine").click({ modifiers: ["ControlOrMeta"] });
  const popup = await opened;
  await expect(popup.getByRole("heading", { name: "engine", exact: true })).toBeVisible();
  await expect(popup.getByRole("img", { name: "atlasのアバター" })).toHaveJSProperty(
    "naturalWidth",
    1,
  );
  await popup.close();
  await input(page).fill("unsent draft before detail");
  await row(page, "atlas/engine").focus();
  await row(page, "atlas/engine").press("Enter");
  await expect(page.getByRole("heading", { name: "engine", exact: true })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "トップページ", exact: true })).toBeFocused();
  await page.goBack();
  await location(page, "/search", { q: "explore", sort: "forks-desc", page: "2" });
  await expect(input(page)).toHaveValue("explore");
  await expect(row(page, "atlas/engine")).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("heading", { name: "engine", exact: true })).toBeVisible();
  await page
    .getByRole("navigation", { name: "パンくず" })
    .getByRole("link", { name: "atlas", exact: true })
    .click();
  await location(page, "/atlas", { sort: "forks-desc" });
  await expect(input(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "検索語を消す" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "パンくず" })).toContainText("atlas");
  await sort(page).selectOption("updated-asc");
  await expect(sort(page)).toHaveValue("updated-asc");
  await page.getByRole("link", { name: "次のページ" }).click();
  await location(page, "/atlas", { sort: "updated-asc", page: "2" });
  await row(page, "atlas/engine").click();
  await location(page, "/atlas/engine", { from: "owner", sort: "updated-asc", page: "2" });
  await page.goBack();
  await location(page, "/atlas", { sort: "updated-asc", page: "2" });
  await page.goForward();
  await expect(page.getByRole("heading", { name: "engine", exact: true })).toBeVisible();
});

test("ページ端のkeyboard到着、成功と空と失敗、focus保護", async ({ page, request }) => {
  const items = Array.from({ length: 20 }, (_, index) => repo(100 + index, `entry-${index}`));
  const outcomes = [
    {
      query: "page-success",
      heading: "「page-success」の検索結果（2 / 2 ページ）",
      response: { body: searchResult({ items: [repo(120, "last")], total_count: 21 }) },
    },
    {
      query: "page-empty",
      heading: "このページに表示できる結果がありません",
      response: { body: searchResult({ items: [], total_count: 21 }) },
    },
    {
      query: "page-failure",
      heading: "検索できませんでした",
      response: { status: 503, body: { message: "unavailable" } },
    },
  ];
  await configure(request, [
    ...outcomes.flatMap((outcome) => [
      searchRoute(outcome.query, items, { total: 21, page: 1 }),
      {
        kind: "search" as const,
        match: { q: outcome.query, page: 2 },
        responses: [{ ...outcome.response, hold: outcome.query }],
      },
    ]),
    searchRoute("keep-focus", items, { total: 21, page: 1 }),
    searchRoute("keep-focus", [repo(121, "focus-last")], {
      total: 21,
      page: 2,
      hold: "keep-focus",
    }),
  ]);
  for (const outcome of outcomes) {
    await page.goto(`/search?q=${outcome.query}`);
    const next = page.getByRole("link", { name: "次のページ", exact: true });
    await next.focus();
    const previousY = await page.evaluate(() => window.scrollY);
    expect(previousY).toBeGreaterThan(0);
    await next.press("Enter");
    await pending(request, outcome.query);
    expect(await page.evaluate(() => window.scrollY)).toBeCloseTo(previousY, 0);
    await expect(row(page, "atlas/entry-0")).toHaveAttribute(
      "href",
      `/atlas/entry-0?q=${outcome.query}`,
    );
    await release(request, outcome.query);
    await expect(page.getByRole("heading", { name: outcome.heading, exact: true })).toBeFocused();
    if (outcome.query === "page-empty") {
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: "最初のページへ戻る" })).toBeFocused();
      await page.goBack();
      await expect(next).toBeVisible();
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(previousY, 0);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    }
  }
  await page.goto("/search?q=keep-focus");
  await page.getByRole("link", { name: "次のページ", exact: true }).press("Enter");
  await pending(request, "keep-focus");
  await input(page).click();
  await input(page).fill("still editing");
  await release(request, "keep-focus");
  await expect(row(page, "atlas/focus-last")).toBeVisible();
  await expect(input(page)).toBeFocused();
  await expect(input(page)).toHaveValue("still editing");
});
