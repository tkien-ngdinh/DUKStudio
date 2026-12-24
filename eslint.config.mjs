import js from "@eslint/js";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default [
  {
    ignores: ["client/dist/", "**/uploads/", "local-notes/", "node_modules/"],
  },
  {
    linterOptions: { reportUnusedDisableDirectives: "error" },
  },
  {
    name: "gradstudio/client",
    files: ["client/src/**/*.{js,jsx}"],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { react, "react-hooks": reactHooks },
    rules: {
      ...js.configs.recommended.rules,
      "react/jsx-key": "error",
      "react/jsx-no-undef": "error",
      "react/jsx-uses-vars": "error",
      "react-hooks/exhaustive-deps": "error",
      "react-hooks/rules-of-hooks": "error",
    },
  },
  {
    name: "gradstudio/vite",
    files: ["client/vite.config.js"],
    languageOptions: { globals: globals.nodeBuiltin },
    rules: js.configs.recommended.rules,
  },
  {
    name: "gradstudio/server",
    files: ["server/{src,scripts,test}/**/*.js"],
    languageOptions: {
      sourceType: "commonjs",
      globals: globals.node,
    },
    rules: js.configs.recommended.rules,
  },
];
