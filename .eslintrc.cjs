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
      // DOM XSS sinks (issue #378). Build elements with React or textContent instead; see docs/trusted-types.md.
      { property: 'innerHTML', message: 'Trusted Types: build DOM with React or textContent (docs/trusted-types.md).' },
      { property: 'outerHTML', message: 'Trusted Types: build DOM with React or textContent (docs/trusted-types.md).' },
      { property: 'insertAdjacentHTML', message: 'Trusted Types: build DOM with React or textContent (docs/trusted-types.md).' },
      { object: 'document', property: 'write', message: 'Trusted Types: document.write is banned (docs/trusted-types.md).' },
      { object: 'document', property: 'writeln', message: 'Trusted Types: document.write is banned (docs/trusted-types.md).' },
    ],
    'no-restricted-syntax': [
      'error',
      {
        selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
        message: 'Use TrustedSvg (src/components/ui/TrustedSvg.tsx); see docs/trusted-types.md.',
      },
    ],
    'no-eval': 'error',
    'no-implied-eval': 'error',
    'no-new-func': 'error',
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
      files: ['src/services/**/*.ts', 'src/services/**/*.tsx'],
      rules: {
        '@typescript-eslint/no-non-null-assertion': 'error',
      },
    },
  ],
}
