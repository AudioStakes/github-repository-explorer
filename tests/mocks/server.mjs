import { createServer } from "node:http";
import { HttpResponse, http, passthrough } from "msw";
import { setupServer } from "msw/node";

if (process.env["E2E_MOCKS"] !== "1" || process.env["APP_DEPLOYMENT"] !== "local") {
  throw new Error("GitHub mock preload requires E2E_MOCKS=1 and APP_DEPLOYMENT=local");
}

const port = Number(process.env["GITHUB_MOCK_CONTROL_PORT"] ?? "4318");
if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
  throw new Error("GITHUB_MOCK_CONTROL_PORT must be a valid TCP port");
}

const cacheEpoch = Symbol.for("github-repo-search.repository-cache-test-epoch");
let epoch = 0;
let faultRemaining = 0;
Object.defineProperty(globalThis, cacheEpoch, {
  configurable: true,
  get() {
    if (faultRemaining > 0) {
      faultRemaining--;
      throw new Error("E2E_UNEXPECTED_SENTINEL");
    }
    return epoch;
  },
});
let routes = [];
let requests = [];
let violations = [];
let nextRequestId = 0;
const pending = new Map();

function violate(kind, request) {
  const violation = { kind, method: request.method, url: request.url };
  violations.push(violation);
  return HttpResponse.json({ message: "Undefined mock HTTP request" }, { status: 500 });
}

function describeRequest(request, url) {
  const parameters = url.searchParams;
  const rawQ = parameters.get("q");
  if (request.method === "GET" && url.pathname === "/search/repositories") {
    const rawSort = parameters.get("sort");
    const order = parameters.get("order");
    return {
      kind: "search",
      rawQ,
      q: rawQ?.replace(/ is:public$/u, "") ?? "",
      sort: rawSort === null ? "best-match" : `${rawSort}-${order ?? "desc"}`,
      page: Number(parameters.get("page") ?? "1"),
    };
  }
  const target = /^\/repos\/([^/]+)\/([^/]+)$/u.exec(url.pathname);
  if (request.method === "GET" && target !== null) {
    return {
      kind: "repository",
      owner: decodeURIComponent(target[1]),
      name: decodeURIComponent(target[2]),
    };
  }
  return null;
}

function waitForRelease(key, record, signal) {
  if (signal.aborted) return Promise.resolve(false);
  return new Promise((resolve) => {
    const finish = (released) => {
      signal.removeEventListener("abort", abort);
      pending.delete(record.id);
      resolve(released);
    };
    const abort = () => {
      finish(false);
    };
    pending.set(record.id, { key, release: finish });
    signal.addEventListener("abort", abort, { once: true });
  });
}

const mock = setupServer(
  http.all("*", async ({ request }) => {
    const url = new URL(request.url);
    if (["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) return passthrough();
    if (url.origin !== "https://api.github.com") return violate("external-http", request);
    const description = describeRequest(request, url);
    const record = {
      id: ++nextRequestId,
      ...description,
      completed: false,
    };
    requests.push(record);
    const route = routes.find(
      (candidate) =>
        description?.kind === candidate.kind &&
        Object.entries(candidate.match ?? {}).every(([key, value]) => description[key] === value),
    );
    if (route === undefined) {
      record.completed = true;
      return violate("undefined-github-request", request);
    }
    const response = route.responses[Math.min(route.cursor++, route.responses.length - 1)];
    if (response.hold !== undefined) {
      const released = await waitForRelease(response.hold, record, request.signal);
      if (!released) {
        record.completed = true;
        return HttpResponse.error();
      }
    }
    record.completed = true;
    const options = {
      status: response.status ?? 200,
      headers: response.headers,
    };
    if ([204, 205, 304].includes(options.status)) return new HttpResponse(null, options);
    return HttpResponse.json(Object.hasOwn(response, "body") ? response.body : {}, options);
  }),
);

mock.listen({
  onUnhandledFrame({ frame }) {
    violations.push({ kind: "unhandled-frame", type: frame.type });
    throw new Error("Mock network frame had no handler");
  },
});
mock.events.on("unhandledException", () => {
  violations.push({ kind: "mock-handler-exception" });
});

function validateRoutes(value) {
  if (!Array.isArray(value)) throw new Error("reset requires a routes array");
  return value.map((route) => {
    if (route === null || !["search", "repository"].includes(route.kind)) {
      throw new Error("route kind must be search or repository");
    }
    if (!Array.isArray(route.responses) || route.responses.length === 0) {
      throw new Error("each route requires at least one response");
    }
    if (
      Object.keys(route.match ?? {}).some(
        (key) => !["q", "sort", "page", "owner", "name"].includes(key),
      )
    ) {
      throw new Error("unknown route match field");
    }
    for (const response of route.responses) {
      if (response === null || typeof response !== "object") {
        throw new Error("route responses must be objects");
      }
      if (response.hold !== undefined && (typeof response.hold !== "string" || !response.hold)) {
        throw new Error("hold must be a nonempty string");
      }
      if (
        response.status !== undefined &&
        (!Number.isInteger(response.status) || response.status < 200 || response.status > 599)
      ) {
        throw new Error("response status must be between 200 and 599");
      }
    }
    return { ...route, cursor: 0 };
  });
}

async function readBody(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 2_000_000) throw new Error("control payload exceeds 2 MB");
  }
  return JSON.parse(body);
}

function send(response, status, body) {
  response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  response.end(JSON.stringify(body));
}

const control = createServer(async (request, response) => {
  try {
    if (request.headers.origin !== undefined) {
      send(response, 403, { error: "control API accepts direct loopback clients only" });
      return;
    }
    if (request.method === "GET" && request.url === "/state") {
      send(response, 200, {
        requests,
        violations,
        pending: Array.from(pending.values(), ({ key }) => ({ key })),
      });
      return;
    }
    if (request.method === "POST" && request.url === "/reset") {
      const body = await readBody(request);
      const nextRoutes = validateRoutes(body.routes);
      for (const item of pending.values()) item.release(false);
      routes = nextRoutes;
      requests = [];
      violations = [];
      nextRequestId = 0;
      faultRemaining = 0;
      epoch++;
      send(response, 200, { ok: true });
      return;
    }
    if (request.method === "POST" && request.url === "/fault") {
      const { kind, remaining } = await readBody(request);
      if (kind !== "unexpected" || ![0, 1].includes(remaining)) {
        throw new Error("fault requires kind unexpected and remaining 0 or 1");
      }
      faultRemaining = remaining;
      send(response, 200, { ok: true });
      return;
    }
    if (request.method === "POST" && request.url === "/release") {
      const { key } = await readBody(request);
      if (typeof key !== "string" || key.length === 0)
        throw new Error("release requires a nonempty key");
      let released = 0;
      for (const item of pending.values()) {
        if (item.key === key) {
          item.release(true);
          released++;
        }
      }
      send(response, 200, { released });
      return;
    }
    send(response, 404, { error: "unknown control operation" });
  } catch (error) {
    send(response, 400, {
      error: error instanceof Error ? error.message : "invalid control payload",
    });
  }
});

await new Promise((resolve, reject) => {
  control.once("error", reject);
  control.listen(port, "127.0.0.1", resolve);
});
control.unref();
