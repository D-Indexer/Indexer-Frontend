module.exports = {
  root: true,
  env: {
    browser: true,
    es2020: true,
  },
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
  ],
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
  },
  plugins: ['@typescript-eslint', 'jsdoc'],
  rules: {
    'no-restricted-globals': [
      'error',
      {
        name: 'localStorage',
        message: 'Use the typed storage wrapper in src/services/storage instead.',
      },
      {
        name: 'sessionStorage',
        message: 'Use the typed storage wrapper in src/services/storage instead.',
      },
    ],
    'no-restricted-properties': [
      'error',
      {
        object: 'window',
        property: 'localStorage',
        message: 'Use the typed storage wrapper in src/services/storage instead.',
      },
      {
        object: 'window',
        property: 'sessionStorage',
        message: 'Use the typed storage wrapper in src/services/storage instead.',
      },
    ],
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/no-unused-vars': [
      'error',
      {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
      },
    ],
  },
  overrides: [
    {
      files: ['src/**/*.ts', 'src/**/*.tsx'],
      parserOptions: {
        project: ['./tsconfig.json'],
        tsconfigRootDir: __dirname,
      },
      extends: ['plugin:@typescript-eslint/recommended-type-checked'],
      rules: {
        '@typescript-eslint/no-floating-promises': 'error',
        '@typescript-eslint/no-misused-promises': 'error',
        '@typescript-eslint/switch-exhaustiveness-check': 'error',
        '@typescript-eslint/await-thenable': 'error',
        '@typescript-eslint/no-unnecessary-condition': 'error',
      },
    },
    {
      files: ['src/services/**/*.ts', 'src/services/**/*.tsx'],
      rules: {
        '@typescript-eslint/no-non-null-assertion': 'error',
      },
    },
    {
      // Inline style attributes break a strict `style-src` CSP (issue #432).
      files: ['src/**/*.tsx', 'src/**/*.jsx'],
      excludedFiles: ['src/storybook/**', '**/*.stories.*'],
      rules: {
        'react/forbid-dom-props': ['error', { forbid: ['style'] }],
      },
    },
  ],
}
