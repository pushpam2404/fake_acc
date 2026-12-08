import cloudflare from '@cloudflare/oxlint-config';
import { defineConfig } from 'oxlint';

// Baseline: every rule that failed on adoption is off. Re-enable one per commit.
export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: cloudflare.ignorePatterns,
  rules: {
    'typescript/array-type': 'off',
    'typescript/consistent-type-imports': 'off',
    'typescript/no-floating-promises': 'off',
    'typescript/no-misused-promises': 'off',
    'typescript/no-non-null-assertion': 'off',
    'typescript/no-unnecessary-type-assertion': 'off',
    'typescript/no-unsafe-return': 'off',
    'typescript/no-unsafe-type-assertion': 'off',
    'unicorn/catch-error-name': 'off',
    'unicorn/numeric-separators-style': 'off',
    'unicorn/prefer-dom-node-append': 'off',
    'unicorn/prefer-number-properties': 'off',
  },
  // The preset re-enables this for TS files, so turn it off there too.
  overrides: [
    { files: ['**/*.ts', '**/*.tsx'], rules: { 'typescript/no-floating-promises': 'off' } },
    // Standard React 18 mount-fetch / prop-reset effects (no React Compiler).
    {
      files: ['src/EscalationView.tsx', 'src/NetworkGraph.tsx', 'src/SessionManager.tsx'],
      rules: { 'react/set-state-in-effect': 'off' },
    },
  ],
});
