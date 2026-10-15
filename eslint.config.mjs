import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // The browser extension is a separate deployable with its own runtime
    // (chrome.* APIs, importScripts, cross-file shared globals) - not
    // Next.js/React code, so the app's lint rules don't apply to it.
    "extension/**",
    // The mobile app is a separate Expo/React Native project with its own
    // package.json, tsconfig, and lint setup (see `typecheck:mobile`) - not
    // part of this Next.js app, so the app's lint rules don't apply to it.
    "mobile/**",
  ]),
]);

export default eslintConfig;
