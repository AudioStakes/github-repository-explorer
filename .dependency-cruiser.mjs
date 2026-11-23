import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

// Next.js resolves these two virtual marker names in its bundler. Verify that
// this Next installation supplies them; allow only their exact unresolved names.
for (const marker of ["server-only", "client-only"]) {
  require.resolve(`next/dist/compiled/${marker}`);
}

const testOnly =
  "(^|/)(__tests__|__mocks__|__fixtures__|fixtures|mocks|test-utils|tests?|e2e)(/|$)|\\.(test|spec|mock|fixture)\\.[cm]?[jt]sx?$";

const config = {
  forbidden: [
    {
      name: "no-sdk-outside-github-adapter",
      severity: "error",
      comment:
        "Keep Octokit imports, including types, in src/lib/github.ts. Call the adapter with application DTOs instead.",
      from: { path: "^src/", pathNot: `${testOnly}|^src/lib/github\\.ts$` },
      to: { path: "(^|/)@octokit/" },
    },
    {
      name: "no-runtime-cycles",
      severity: "error",
      comment:
        "Runtime cycles are forbidden. A cycle broken by an erased type-only edge is allowed; TypeScript still checks its types.",
      from: { path: "^src/" },
      to: {
        circular: true,
        viaOnly: {
          dependencyTypesNot: ["type-only", "pre-compilation-only"],
        },
      },
    },
    {
      name: "no-unresolved-imports",
      severity: "error",
      from: {},
      to: { couldNotResolve: true, pathNot: "^(server-only|client-only)$" },
    },
    {
      name: "no-undeclared-packages",
      severity: "error",
      from: {},
      to: { dependencyTypes: ["npm-no-pkg", "npm-unknown"] },
    },
    {
      name: "no-production-to-test",
      severity: "error",
      comment:
        "Production source must not import tests, mocks, fixtures or test helpers. Tests may import production source.",
      from: { path: "^src/", pathNot: testOnly },
      to: { path: testOnly },
    },
    {
      name: "no-runtime-dev-dependencies",
      severity: "error",
      comment:
        "Production JS/TS must not import development-only runtime code. Type-only references and test source are allowed; build configuration lives outside src.",
      from: { path: "^src/", pathNot: testOnly },
      to: {
        dependencyTypes: ["npm-dev"],
        dependencyTypesNot: ["type-only", "pre-compilation-only"],
      },
    },
  ],
  options: {
    // Preserve external edges for undeclared-package checks; do not scan vendors.
    doNotFollow: { path: "(^|/)node_modules/" },
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: "specify",
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default"],
      mainFields: ["module", "main", "types", "typings"],
    },
  },
};

export default config;
