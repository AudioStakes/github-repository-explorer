import {
  type APIRequestContext,
  test as base,
  expect,
  type Locator,
  type Page,
} from "@playwright/test";
import { z } from "zod";
import {
  avatarPNG,
  type RepositoryOptions,
  repository,
  searchResult,
} from "../support/github-fixtures.mjs";

export { expect, searchResult };

type MockResponse = {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
  hold?: string;
};

type MockRoute = {
  kind: "search" | "repository";
  match: Record<string, string | number>;
  responses: MockResponse[];
};

const mockStateSchema = z.object({
  requests: z.array(
    z.object({
      kind: z.enum(["search", "repository"]),
      q: z.string().optional(),
      rawQ: z.string().nullable().optional(),
      owner: z.string().optional(),
      name: z.string().optional(),
      sort: z.string().optional(),
      page: z.number().optional(),
      completed: z.boolean(),
    }),
  ),
  pending: z.array(z.object({ key: z.string() })),
  violations: z.array(z.unknown()),
});

type MockState = z.infer<typeof mockStateSchema>;

const controlURL = "http://127.0.0.1:4318";

export async function configure(request: APIRequestContext, routes: MockRoute[]) {
  await expect(await request.post(`${controlURL}/reset`, { data: { routes } })).toBeOK();
}

export async function state(request: APIRequestContext): Promise<MockState> {
  const response = await request.get(`${controlURL}/state`);
  await expect(response).toBeOK();
  return mockStateSchema.parse(await response.json());
}

export async function release(request: APIRequestContext, key: string) {
  await expect(await request.post(`${controlURL}/release`, { data: { key } })).toBeOK();
}

export async function pending(request: APIRequestContext, key: string) {
  await expect
    .poll(async () => (await state(request)).pending.map((entry) => entry.key))
    .toContain(key);
}

export async function unexpectedFault(request: APIRequestContext) {
  await expect(
    await request.post(`${controlURL}/fault`, { data: { kind: "unexpected", remaining: 1 } }),
  ).toBeOK();
}

export function repo(id: number, name: string, owner = "atlas", options: RepositoryOptions = {}) {
  return repository({ id, owner, name, ...options });
}

export function searchRoute(
  q: string,
  items: unknown[],
  options: {
    total?: number;
    incomplete?: boolean;
    page?: number;
    sort?: string;
    hold?: string;
  } = {},
): MockRoute {
  return {
    kind: "search",
    match: {
      q,
      ...(options.page === undefined ? {} : { page: options.page }),
      ...(options.sort === undefined ? {} : { sort: options.sort }),
    },
    responses: [
      {
        body: searchResult({
          items,
          total_count: options.total ?? items.length,
          incomplete_results: options.incomplete ?? false,
        }),
        ...(options.hold === undefined ? {} : { hold: options.hold }),
      },
    ],
  };
}

export function detailRoute(owner: string, name: string, responses: MockResponse[]): MockRoute {
  return { kind: "repository", match: { owner, name }, responses };
}

export function input(page: Page) {
  return page.getByRole("searchbox", { name: "検索キーワード" });
}

export function sort(page: Page) {
  return page.getByRole("combobox", { name: "並び順" });
}

export function row(page: Page, fullName: string) {
  return page.getByRole("link", { name: fullName, exact: false });
}

export async function submit(page: Page, query: string) {
  await input(page).fill(query);
  await input(page).press("Enter");
}

export async function location(page: Page, pathname: string, params: Record<string, string> = {}) {
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === pathname &&
      Object.entries(params).every(([name, value]) => url.searchParams.get(name) === value),
  );
}

export async function metric(page: Page, label: string, value: string) {
  await expect(
    page
      .getByRole("article")
      .getByText(label, { exact: true })
      .locator("..")
      .getByRole("definition"),
  ).toHaveText(value);
}

export async function noOverflow(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);
}

export async function bounds(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  if (box === null) throw new Error("Expected visible element to have bounds");
  return box;
}

export const test = base.extend<{ githubIsolation: void }>({
  githubIsolation: [
    async ({ baseURL, context, request }, runTest, testInfo) => {
      if (baseURL === undefined) throw new Error("E2E tests require a base URL");
      const appOrigin = new URL(baseURL).origin;
      const avatarURL = /^https:\/\/avatars\.githubusercontent\.com\/(?:u|in)\//u;
      // Cover both image requests in every tab, including newly opened repository details.
      await context.route(
        (url) =>
          avatarURL.test(url.href) ||
          (url.origin === appOrigin &&
            url.pathname === "/_next/image" &&
            avatarURL.test(url.searchParams.get("url") ?? "")),
        (route) => route.fulfill({ contentType: "image/png", body: avatarPNG }),
      );
      try {
        await configure(request, []);
        await runTest();
      } finally {
        const snapshot = await state(request);
        await testInfo.attach("github-requests", {
          body: JSON.stringify(snapshot, null, 2),
          contentType: "application/json",
        });
        await configure(request, []);
        expect(snapshot.violations, "All upstream HTTP must be defined and isolated").toEqual([]);
      }
    },
    { auto: true },
  ],
});
