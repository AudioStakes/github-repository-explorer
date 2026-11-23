import "server-only";
import { parseServerConfig } from "./server-config-policy";

export function readServerConfig() {
  return parseServerConfig({
    deployment: process.env["APP_DEPLOYMENT"],
    token: process.env["GITHUB_TOKEN"],
  });
}
