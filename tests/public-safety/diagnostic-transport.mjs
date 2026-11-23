import { appendFileSync, writeFileSync } from "node:fs";

const evidence = "artifacts/verification/public-safety";
writeFileSync(`${evidence}/upstream-requests.txt`, "");
writeFileSync(`${evidence}/unexpected-network.txt`, "");

// This preload belongs only to the diagnostic public-safety server.
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (url.origin !== "https://api.github.com" || url.pathname !== "/search/repositories") {
    appendFileSync(`${evidence}/unexpected-network.txt`, `${url.origin}${url.pathname}\n`);
    throw new Error("Unexpected diagnostic network");
  }
  if (
    new Headers(init?.headers).get("authorization") !== "token invalid-public-safety-token-sentinel"
  ) {
    throw new Error("Diagnostic authentication missing");
  }
  appendFileSync(`${evidence}/upstream-requests.txt`, "search\n");
  return Response.json({ message: "PUBLIC_SAFETY_PRIVATE_BODY_SENTINEL" }, { status: 503 });
};
