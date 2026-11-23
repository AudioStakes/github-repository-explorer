import {
  configure,
  expect,
  input,
  location,
  pending,
  release,
  repo,
  row,
  searchResult,
  searchRoute,
  state,
  submit,
  test,
  unexpectedFault,
} from "./support";

test("検索とownerの条件保持、制限待機と手動回復", async ({ page, request }) => {
  const body = searchResult({ items: [repo(70, "restored")], total_count: 41 });
  await configure(request, [
    {
      kind: "search",
      match: { q: "failure", page: 2, sort: "forks-asc" },
      responses: [
        { status: 503, body: { message: "DO_NOT_EXPOSE" } },
        { status: 422, body: { message: "UPSTREAM_422_WITHOUT_INPUT_EVIDENCE" } },
        { body, hold: "search-retry" },
      ],
    },
    {
      kind: "search",
      match: { q: "user:atlas fork:true", page: 2, sort: "forks-asc" },
      responses: [
        { status: 429, body: { message: "secondary rate limit" }, headers: { "retry-after": "1" } },
        { body },
      ],
    },
  ]);
  await page.goto("/search?q=failure&sort=forks-asc&page=2");
  await expect(
    page.getByRole("heading", { name: "検索できませんでした", exact: true }),
  ).toBeVisible();
  await input(page).fill("unsent draft");
  await expect(page.getByRole("main")).not.toContainText("DO_NOT_EXPOSE");
  const failedURL = page.url();
  await page.getByRole("button", { name: "再読み込みして再試行", exact: true }).click();
  await expect
    .poll(
      async () =>
        (await state(request)).requests.filter((entry) => entry.q === "failure" && entry.completed)
          .length,
    )
    .toBe(2);
  await expect(
    page.getByRole("heading", { name: "検索できませんでした", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/キーワードを見直すか、時間をおいて再試行/)).toBeVisible();
  await expect(input(page)).toHaveValue("unsent draft");
  await expect(page).toHaveURL(failedURL);
  await expect(page.getByRole("main")).not.toContainText("UPSTREAM_422_WITHOUT_INPUT_EVIDENCE");
  await expect(
    page.getByRole("button", { name: "再読み込みして再試行", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "再読み込みして再試行", exact: true }).click();
  await pending(request, "search-retry");
  await expect(input(page)).toHaveValue("unsent draft");
  await release(request, "search-retry");
  await expect(row(page, "atlas/restored")).toBeVisible();
  await expect(page).toHaveURL(failedURL);
  await expect(input(page)).toHaveValue("unsent draft");
  await page.goto("/atlas?sort=forks-asc&page=2&q=ignored");
  await expect(page.getByRole("button", { name: "再試行までお待ちください" })).toBeDisabled();
  await expect(input(page)).toHaveCount(0);
  await expect(page.getByRole("main")).not.toContainText("DO_NOT_EXPOSE");
  await expect(
    page.getByRole("button", { name: "再読み込みして再試行", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "再読み込みして再試行", exact: true }).click();
  await expect(row(page, "atlas/restored")).toBeVisible();
  await location(page, "/atlas", { sort: "forks-asc", page: "2" });
});

test("上限qの修正と標準error境界からのretry", async ({ page, request }) => {
  await configure(request, [searchRoute("boundary", [repo(80, "boundary")])]);
  await page.goto(`/search?q=${"😀".repeat(129)}`);
  await expect(
    page.getByRole("heading", { name: "検索キーワードを短くしてください" }),
  ).toBeVisible();
  expect((await state(request)).requests).toHaveLength(0);
  await unexpectedFault(request);
  try {
    await submit(page, "boundary");
    await expect(
      page.getByRole("heading", { name: "予期しないエラーが発生しました" }),
    ).toBeVisible();
    await expect(page.getByRole("main").getByRole("alert")).not.toContainText(
      "E2E_UNEXPECTED_SENTINEL",
    );
    await page.getByRole("button", { name: "再読み込みして再試行", exact: true }).click();
    await expect(row(page, "atlas/boundary")).toBeVisible();
    await location(page, "/search", { q: "boundary" });
  } finally {
    // The preload-only fault checks boundary recovery, not HTTP failure classification.
    await request.post("http://127.0.0.1:4318/fault", {
      data: { kind: "unexpected", remaining: 0 },
    });
  }
});
