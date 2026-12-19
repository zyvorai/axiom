// Focused lint: catches the mistakes a bundler happily ships (an undefined variable or
// JSX component throws at runtime, e.g. a removed import). Deliberately NOT a full
// style ruleset. hooks rules run via `npm run lint`.
const react = require("eslint-plugin-react");
const hooks = require("eslint-plugin-react-hooks");
const globals = require("globals");

module.exports = [
  { ignores: ["build/**", "node_modules/**", "scripts/**", "vite.config.mjs", "tailwind.config.js", "postcss.config.js", "eslint.config.js"] },
  {
    files: ["src/**/*.{js,jsx}"],
    linterOptions: { reportUnusedDisableDirectives: "off" },
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser },
    },
    plugins: { react, "react-hooks": hooks },
    rules: {
      "no-undef": "error",
      "react/jsx-no-undef": "error",
      "react/jsx-uses-vars": "error", // mark JSX-used imports as used
      "react-hooks/rules-of-hooks": "error",
    },
  },
];
