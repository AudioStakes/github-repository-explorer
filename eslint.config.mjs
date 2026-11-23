import js from "@eslint/js";
import eslintComments from "@eslint-community/eslint-plugin-eslint-comments";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import tseslint from "typescript-eslint";

const testApiMember =
  "MemberExpression:matches(" +
  "[object.name=/^(test|it|describe|suite|testInfo)$/]," +
  "[object.object.name=/^(test|it|describe|suite)$/]," +
  "[object.object.object.name=/^(test|it|describe|suite)$/]," +
  "[object.callee.object.name=/^test$/]," +
  "[object.object.name=/^(vitest|playwright)$/]" +
  ")";

const appearanceAttribute = {
  selector: "JSXAttribute[name.name=/^(className|style)$/]",
  message:
    "Keep appearance in src/components/ui, layout-composition.tsx, or home-link.tsx. See eslint.config.mjs for exact accessibility exceptions.",
};

export default defineConfig([
  globalIgnores([
    "artifacts/**",
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "next-env.d.ts",
  ]),
  js.configs.recommended,
  ...nextVitals,
  {
    plugins: {
      "@eslint-community/eslint-comments": eslintComments,
    },
    linterOptions: {
      reportUnusedDisableDirectives: "error",
      reportUnusedInlineConfigs: "error",
    },
    rules: {
      "@eslint-community/eslint-comments/no-unlimited-disable": "error",
      "@eslint-community/eslint-comments/require-description": "error",
      eqeqeq: ["error", "always"],
      "no-alert": "error",
      "no-console": ["error", { allow: ["warn", "error"] }],
      "no-debugger": "error",
      "no-duplicate-imports": ["error", { allowSeparateTypeImports: true }],
      "no-eval": "error",
      "no-implicit-coercion": "error",
      "no-var": "error",
      "object-shorthand": ["error", "always"],
      "prefer-const": "error",
    },
  },
  {
    files: ["**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    rules: {
      "react/jsx-boolean-value": ["error", "never"],
      "react/jsx-curly-brace-presence": ["error", { props: "never", children: "never" }],
      "react-hooks/exhaustive-deps": "error",
    },
  },
  {
    files: ["**/*.{ts,tsx,mts,cts}"],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/array-type": ["error", { default: "array-simple" }],
      "@typescript-eslint/ban-ts-comment": [
        "error",
        {
          "ts-expect-error": "allow-with-description",
          "ts-ignore": true,
          "ts-nocheck": true,
          minimumDescriptionLength: 12,
        },
      ],
      "@typescript-eslint/consistent-type-assertions": [
        "error",
        {
          assertionStyle: "as",
          objectLiteralTypeAssertions: "never",
          arrayLiteralTypeAssertions: "never",
        },
      ],
      "@typescript-eslint/consistent-type-definitions": ["error", "type"],
      "@typescript-eslint/consistent-type-exports": "error",
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "separate-type-imports" },
      ],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-floating-promises": [
        "error",
        { checkThenables: true, ignoreIIFE: false, ignoreVoid: false },
      ],
      "@typescript-eslint/no-import-type-side-effects": "error",
      "@typescript-eslint/no-misused-promises": [
        "error",
        { checksConditionals: true, checksSpreads: true, checksVoidReturn: true },
      ],
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/no-unnecessary-condition": "error",
      "@typescript-eslint/no-unsafe-type-assertion": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { args: "after-used", caughtErrors: "all", ignoreRestSiblings: true },
      ],
      "@typescript-eslint/prefer-nullish-coalescing": "error",
      "@typescript-eslint/prefer-optional-chain": "error",
      "@typescript-eslint/restrict-template-expressions": [
        "error",
        { allowAny: false, allowBoolean: false, allowNullish: false, allowNumber: true },
      ],
      "@typescript-eslint/strict-boolean-expressions": [
        "error",
        {
          allowAny: false,
          allowNullableBoolean: false,
          allowNullableNumber: false,
          allowNullableObject: true,
          allowNullableString: false,
          allowNumber: false,
          allowString: false,
        },
      ],
      "@typescript-eslint/switch-exhaustiveness-check": [
        "error",
        { considerDefaultExhaustiveForUnions: false, requireDefaultForNonUnion: true },
      ],
    },
  },
  {
    files: ["src/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
  },
  {
    name: "style-ownership",
    files: ["src/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    ignores: [
      "src/components/ui/**",
      "src/components/layout-composition.tsx",
      "src/components/home-link.tsx",
      "src/**/*.{test,spec,mock,fixture}.{js,jsx,mjs,cjs,ts,tsx,mts,cts}",
      "src/**/{__tests__,__mocks__,__fixtures__,fixtures,mocks,test-utils,test,tests,e2e}/**",
    ],
    rules: { "no-restricted-syntax": ["error", appearanceAttribute] },
  },
  ...[
    { files: ["src/app/layout.tsx"], className: "sr-only focus:not-sr-only" },
    {
      files: [
        "src/components/repository-results.tsx",
        "src/components/repository-updated-time.tsx",
        "src/components/search-loading.tsx",
        "src/components/search-page-link.tsx",
      ],
      className: "sr-only",
    },
  ].map(({ files, className }) => ({
    files,
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: "JSXAttribute[name.name='style']", message: appearanceAttribute.message },
        {
          selector: `JSXAttribute[name.name='className']:not([value.type='Literal'][value.value=${JSON.stringify(className)}])`,
          message: appearanceAttribute.message,
        },
      ],
    },
  })),
  {
    name: "github-sdk-contract",
    files: ["src/lib/github.ts"],
    rules: {
      "@typescript-eslint/explicit-module-boundary-types": "error",
      "no-restricted-syntax": [
        "error",
        appearanceAttribute,
        {
          selector:
            ":matches(ExportNamedDeclaration, ExportAllDeclaration)[source.value=/^@octokit\\//]",
          message:
            "Keep SDK exports inside the GitHub adapter. Export application DTOs and explicit function contracts instead.",
        },
      ],
    },
  },
  {
    files: ["src/**/*.test.{ts,tsx}", "tests/**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    rules: {
      // Do not turn failing acceptance checks into green builds by hiding tests.
      "no-restricted-syntax": [
        "error",
        {
          selector: `${testApiMember}[property.name=/^(only|skip|skipIf|runIf|todo|fixme)$/]`,
          message:
            "Run every committed test. Focusing, skipping, or deferring tests needs a narrow, explained exception.",
        },
        {
          selector: `${testApiMember}[computed=true]`,
          message: "Use explicit test APIs so test selection remains visible to static checks.",
        },
        {
          selector: "VariableDeclarator[init.name=/^(test|it|describe|suite)$/] > ObjectPattern",
          message:
            "Keep test APIs explicit instead of destructuring methods that can disable tests.",
        },
      ],
    },
  },
]);
