import AxeBuilder from "@axe-core/playwright";
import {
  bounds,
  configure,
  expect,
  input,
  location,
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

test("明示検索、IME、手消し、消去と初期化", async ({ page, request }) => {
  const initialSearch = searchRoute("日本語", [repo(1, "language")]);
  await configure(request, [
    {
      ...initialSearch,
      responses: [
        { ...initialSearch.responses[0], hold: "first-search" },
        ...initialSearch.responses,
      ],
    },
  ]);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "GitHub Repo Search", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "検索", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "検索結果" })).toHaveCount(0);
  await expect(sort(page)).toHaveCount(0);
  await expect(input(page)).toHaveAttribute("maxlength", "256");
  const initial = await bounds(input(page));
  const originalInput = await input(page).evaluateHandle((element) => element);
  const originalForm = await page.getByRole("search").evaluateHandle((element) => element);
  await page.clock.install();
  await input(page).fill("日本語");
  await page.clock.runFor(1000);
  await expect(page).toHaveURL("/");
  expect((await state(request)).requests).toHaveLength(0);
  expect((await bounds(input(page))).y).toBeCloseTo(initial.y, 0);
  await input(page).dispatchEvent("compositionstart");
  await input(page).press("Enter");
  await input(page).dispatchEvent("compositionend", { data: "日本語" });
  await input(page).dispatchEvent("keydown", { key: "Enter", keyCode: 229, isComposing: false });
  await page.getByRole("search").dispatchEvent("submit");
  await input(page).dispatchEvent("keyup", { key: "Enter" });
  expect((await state(request)).requests).toHaveLength(0);
  await input(page).press("Escape");
  await input(page).press("/");
  await expect(input(page)).toHaveValue("日本語/");
  await input(page).fill("日本語");
  await input(page).press("Enter");
  await pending(request, "first-search");
  await expect(input(page)).toBeFocused();
  await input(page).pressSequentially(" 追加");
  await release(request, "first-search");
  await expect(row(page, "atlas/language")).toBeVisible();
  await expect(input(page)).toHaveValue("日本語 追加");
  expect(
    await input(page).evaluate((element, original) => element === original, originalInput),
  ).toBe(true);
  expect(
    await page
      .getByRole("search")
      .evaluate((element, original) => element === original, originalForm),
  ).toBe(true);
  await expect(input(page)).toBeFocused();
  expect((await bounds(input(page))).y).toBeLessThan(initial.y);
  await input(page).fill("");
  await expect(row(page, "atlas/language")).toBeVisible();
  expect((await bounds(input(page))).y).toBeLessThan(initial.y);
  await input(page).press("Enter");
  await expect(page.getByRole("region", { name: "検索結果" })).toHaveCount(0);
  await location(page, "/search", { q: "" });
  await input(page).fill("日本語");
  await page.getByRole("button", { name: "検索", exact: true }).click();
  await expect(row(page, "atlas/language")).toBeVisible();
  await input(page).fill(" ");
  await expect(page.getByRole("button", { name: "検索語を消す" })).toBeVisible();
  await page.getByRole("button", { name: "検索語を消す" }).click();
  await expect(input(page)).toHaveValue("");
  await expect(input(page)).toBeFocused();
  await expect(page).toHaveURL("/search");
  await expect(page.getByRole("button", { name: "検索語を消す" })).toHaveCount(0);
  await page.getByRole("link", { name: "GitHub Repo Search", exact: true }).click();
  await expect(page).toHaveURL("/");
});

test("特殊文字URL、同語page1、再読込と履歴", async ({ page, request }) => {
  const query = 'C++ 日本語 "a+b" % & user:atlas';
  await configure(request, [
    searchRoute(query, [repo(2, "first")], { total: 41 }),
    searchRoute("second", [repo(3, "second")]),
  ]);
  await page.goto("/");
  await submit(page, query);
  await expect(row(page, "atlas/first")).toBeVisible();
  await location(page, "/search", { q: query });
  await page.getByRole("link", { name: "次のページ" }).click();
  await location(page, "/search", { q: query, page: "2" });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("2 / 3 ページ");
  await input(page).press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("1 / 3 ページ");
  expect(new URL(page.url()).searchParams.has("page")).toBe(false);
  await submit(page, "second");
  await expect(row(page, "atlas/second")).toBeVisible();
  await page.goBack();
  await expect(input(page)).toHaveValue(query);
  await expect(row(page, "atlas/first")).toBeVisible();
  await page.goForward();
  await expect(input(page)).toHaveValue("second");
  await page.reload();
  await expect(row(page, "atlas/second")).toBeVisible();
  await page.goto(
    `/search?q=${encodeURIComponent(query)}&q=ignored&page=bad&page=2&sort=unknown&sort=stars-desc&obsolete=true`,
  );
  await expect(row(page, "atlas/first")).toBeVisible();
  await expect(sort(page)).toHaveValue("best-match");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("1 / 3 ページ");
  await expect(page.getByRole("search")).toBeVisible();
});

for (const scope of ["search", "owner"]) {
  test(`${scope}: sort待機後に旧一覧のページ送りを確定する`, async ({ page, request }) => {
    const query = scope === "search" ? "page-race" : "user:atlas fork:true";
    const initialUrl = scope === "search" ? "/search?q=page-race" : "/atlas";
    const nextUrl = scope === "search" ? "/search?q=page-race&page=2" : "/atlas?page=2";
    await configure(request, [
      searchRoute(query, [repo(14, "before-page")], { total: 60, sort: "best-match", page: 1 }),
      searchRoute(query, [repo(15, "after-page")], { total: 60, sort: "best-match", page: 2 }),
      searchRoute(query, [repo(16, "discarded-sort")], { sort: "stars-desc", hold: "sort-page" }),
      searchRoute("after-pagination", [repo(17, "submitted")], { sort: "best-match" }),
    ]);
    await page.goto(initialUrl);
    await expect(row(page, "atlas/before-page")).toBeVisible();
    await sort(page).selectOption("stars-desc");
    await pending(request, "sort-page");
    await expect(sort(page)).toHaveValue("stars-desc");
    const next = page.getByRole("link", { name: "次のページ" });
    await expect(next).toHaveAttribute("href", nextUrl);
    await next.focus();
    await next.press("Enter");
    await expect(row(page, "atlas/after-page")).toBeVisible();
    await release(request, "sort-page");
    await expect
      .poll(async () => (await state(request)).requests.every((entry) => entry.completed))
      .toBe(true);
    await expect(page.getByRole("status").filter({ hasText: "更新中" })).toHaveCount(0);
    await expect(page).toHaveURL(nextUrl);
    await expect(sort(page)).toHaveValue("best-match");
    await expect(page.getByRole("status").filter({ hasText: "関連度順" })).toBeVisible();
    await expect(row(page, "atlas/after-page")).toBeVisible();
    await expect(row(page, "atlas/discarded-sort")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    if (scope === "search") {
      await submit(page, "after-pagination");
      await expect(row(page, "atlas/submitted")).toBeVisible();
      await expect(sort(page)).toHaveValue("best-match");
      expect((await state(request)).requests).toContainEqual(
        expect.objectContaining({ q: "after-pagination", sort: "best-match", completed: true }),
      );
    }
  });
}

test("draftと最後のsort、旧行href、応答逆転と消去", async ({ page, request }) => {
  await configure(request, [
    searchRoute("confirmed", [repo(10, "old")], { total: 60, sort: "best-match" }),
    searchRoute("confirmed", [repo(11, "sorted")], { sort: "stars-desc", hold: "sort" }),
    searchRoute("draft", [repo(12, "latest")], { sort: "stars-desc", hold: "latest" }),
    searchRoute("obsolete", [repo(13, "obsolete")], { sort: "stars-desc", hold: "obsolete" }),
  ]);
  await page.goto("/search?q=confirmed&page=2");
  await expect(row(page, "atlas/old")).toBeVisible();
  await expect(sort(page).getByRole("option")).toHaveCount(7);
  const oldHref = await row(page, "atlas/old").getAttribute("href");
  const headingBefore = await bounds(page.getByRole("heading", { level: 1 }));
  const sortBefore = await bounds(sort(page));
  await input(page).fill("draft");
  await sort(page).selectOption("stars-desc");
  await pending(request, "sort");
  await expect(input(page)).toHaveValue("draft");
  await expect(row(page, "atlas/old")).toHaveAttribute("href", oldHref ?? "");
  await expect(page.getByRole("status").filter({ hasText: "更新中" })).toBeVisible();
  expect((await bounds(page.getByRole("heading", { level: 1 }))).y).toBeCloseTo(headingBefore.y, 0);
  expect((await bounds(sort(page))).y).toBeCloseTo(sortBefore.y, 0);
  expect(
    await page
      .getByRole("status")
      .filter({ hasText: "更新中" })
      .evaluate((element) => element.closest('[aria-busy="true"]') === null),
  ).toBe(true);
  expect(
    await row(page, "atlas/old").evaluate((element) => {
      let opacity = 1;
      for (let current: Element | null = element; current !== null; current = current.parentElement)
        opacity *= Number(getComputedStyle(current).opacity);
      return opacity;
    }),
  ).toBe(1);
  expect(
    (await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze()).violations,
  ).toEqual([]);
  await expect(page.getByRole("status").filter({ hasText: "confirmed" })).toContainText("関連度順");
  await input(page).press("Enter");
  await pending(request, "latest");
  await release(request, "latest");
  await expect(row(page, "atlas/latest")).toBeVisible();
  await release(request, "sort");
  await expect
    .poll(async () =>
      (await state(request)).requests
        .filter((entry) => entry.q === "confirmed" && entry.sort === "stars-desc")
        .every((entry) => entry.completed),
    )
    .toBe(true);
  await expect(row(page, "atlas/latest")).toBeVisible();
  await expect(row(page, "atlas/sorted")).toHaveCount(0);
  await expect(input(page)).toHaveValue("draft");
  await expect(sort(page)).toHaveValue("stars-desc");
  await location(page, "/search", { q: "draft", sort: "stars-desc" });
  await submit(page, "obsolete");
  await pending(request, "obsolete");
  await page.getByRole("button", { name: "検索語を消す" }).click();
  await expect(input(page)).toBeFocused();
  await expect(page.getByRole("region", { name: "検索結果" })).toHaveCount(0);
  await release(request, "obsolete");
  await expect
    .poll(async () =>
      (await state(request)).requests
        .filter((entry) => entry.q === "obsolete")
        .every((entry) => entry.completed),
    )
    .toBe(true);
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/search" &&
      url.searchParams.get("sort") === "stars-desc" &&
      !url.searchParams.has("q") &&
      !url.searchParams.has("page"),
  );
  await expect(page.getByRole("region", { name: "検索結果" })).toHaveCount(0);
  await page.getByRole("link", { name: "GitHub Repo Search", exact: true }).click();
  await expect(page).toHaveURL("/");
  await expect(input(page)).toHaveValue("");
  await expect(page.getByRole("region", { name: "検索結果" })).toHaveCount(0);
});

test("完全0、不完全0、空後続、上限とowner欠落", async ({ page, request }) => {
  await configure(request, [
    searchRoute("none", []),
    searchRoute("incomplete", [], { incomplete: true }),
    searchRoute("empty-page", [], { page: 2, total: 21 }),
    searchRoute(
      "large",
      [
        repo(20, "engine", "atlas", { stargazers_count: 123456, forks_count: 0 }),
        repo(21, "engine", "beacon"),
        repo(22, "orphan", "atlas", { owner: null, full_name: "missing/orphan" }),
      ],
      { total: 1001, incomplete: true },
    ),
    searchRoute("cap", [repo(23, "last")], { total: 1001, page: 50 }),
  ]);
  await page.goto("/search?q=none");
  await expect(
    page.getByRole("heading", { name: "一致するリポジトリはありませんでした" }),
  ).toBeVisible();
  await expect(sort(page)).toHaveCount(0);
  await submit(page, "incomplete");
  await expect(page.getByRole("heading", { name: "検索結果を確定できませんでした" })).toBeVisible();
  await expect(page.getByRole("button", { name: "再読み込みして再試行" })).toBeVisible();
  await page.goto("/search?q=empty-page&page=2");
  await expect(
    page.getByRole("heading", { name: "このページに表示できる結果がありません" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "最初のページへ戻る" })).toHaveAttribute(
    "href",
    "/search?q=empty-page",
  );
  await page.goto("/search?q=large");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("1 / 50 ページ");
  await expect(page.getByText(/件数は未確定.*先頭1,000件まで取得可能/)).toBeVisible();
  await expect(page.getByRole("note")).toContainText("件数は未確定");
  await expect(row(page, "atlas/engine")).toHaveAccessibleDescription("Star 123,456 Fork 0");
  await expect(row(page, "atlas/engine")).toContainText("Star 123k");
  await expect(row(page, "atlas/engine")).toContainText("Fork 0");
  await expect(row(page, "beacon/engine")).toHaveAttribute("href", "/beacon/engine?q=large");
  const orphan = page.getByRole("listitem").filter({ hasText: "missing/orphan" });
  await expect(orphan).toBeVisible();
  await expect(orphan.getByRole("link")).toHaveCount(0);
  await expect(orphan.getByRole("img")).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "検索結果" }).getByText("TypeScript", { exact: true }),
  ).toHaveCount(0);
  await page.goto("/search?q=cap&page=50");
  await expect(page.getByRole("button", { name: "次のページ" })).toBeDisabled();
  await expect(page.getByRole("link", { name: "次のページ" })).toHaveCount(0);
});

test("静的トップのHTML、旧queryの無視と検索結果のSSR", async ({ page, request }) => {
  const legacy = "/?q=ignored&sort=stars-desc&page=2";
  const top = await request.get(legacy, { maxRedirects: 0 });
  expect(top.status()).toBe(200);
  expect(top.headers()["location"]).toBeUndefined();
  const topHTML = await top.text();
  expect(topHTML).toContain("GitHub Repo Search");
  expect(topHTML).toMatch(/<form\b[^>]*\baction="\/search"/);
  expect(topHTML).toMatch(/<input\b(?=[^>]*\bname="q")(?=[^>]*\bvalue="")/);
  expect(topHTML).toMatch(/<button\b[^>]*\btype="submit"[^>]*>検索<\/button>/);
  await page.goto(legacy);
  await expect(page).toHaveURL(legacy);
  await expect(input(page)).toHaveValue("");
  await expect(page.locator('input[name="sort"]')).toHaveValue("best-match");
  await expect(page.getByRole("region", { name: "検索結果" })).toHaveCount(0);
  expect((await state(request)).requests).toHaveLength(0);

  await configure(request, [searchRoute("server-only", [repo(300, "server-row")], { total: 21 })]);
  await submit(page, "server-only");
  await expect(row(page, "atlas/server-row")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(legacy);
  await expect(input(page)).toHaveValue("");
  await expect(page.locator('input[name="sort"]')).toHaveValue("best-match");
  await expect(page.getByRole("region", { name: "検索結果" })).toHaveCount(0);
  await page.goForward();
  await expect(input(page)).toHaveValue("server-only");
  await expect(row(page, "atlas/server-row")).toBeVisible();

  const results = await request.get("/search?q=server-only&sort=forks-desc&page=2");
  await expect(results).toBeOK();
  const resultsHTML = await results.text();
  expect(resultsHTML).toMatch(
    /<a\b[^>]*\bhref="\/atlas\/server-row\?q=server-only(?:&amp;|&)sort=forks-desc(?:&amp;|&)page=2"/,
  );
  expect(resultsHTML).toMatch(/<h1\b[^>]*data-repository-results-header/);
  expect((await state(request)).requests).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ q: "server-only", sort: "forks-desc", page: 2, completed: true }),
    ]),
  );
});
