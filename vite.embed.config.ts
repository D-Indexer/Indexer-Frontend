import { defineConfig } from 'vite'
import path from 'path'

/**
 * Library build of the `<folder-verify>` Web Component: a self-contained ES module and an IIFE
 * (for `<script src>` + SRI) in `dist-embed/`.
 * Configure it at build time with the same VITE_* variables as the app (see docs/embed.md).
 */
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  build: {
    outDir: 'dist-embed',
    emptyOutDir: true,
    lib: {
      entry: path.resolve(__dirname, 'src/embed/folder-verify.ts'),
      name: 'FolderVerify',
      formats: ['es', 'iife'],
      fileName: (format) => (format === 'es' ? 'folder-verify.js' : 'folder-verify.iife.js'),
    },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
