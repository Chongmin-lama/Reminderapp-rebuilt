// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    rules: {
      // These screens intentionally sync server data into editable form state
      // once it arrives, and re-memoize callback loaders. The React Compiler
      // rules treat both as anti-patterns, but rewriting every form screen to
      // "derive state during render" would risk regressions for no user value.
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/preserve-manual-memoization": "off",
    },
  },
  {
    ignores: ['dist/*'],
  },
]);
