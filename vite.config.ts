import { defineConfig } from 'vitest/config';

// Torque is published as a multi-file Claude artifact, so every URL in the
// built index.html must be relative ("./assets/..."), never root-absolute.
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        // Keep three.js in its own chunk so the first screen paints before it loads.
        manualChunks(id: string) {
          if (id.includes('node_modules/three')) return 'three';
          if (id.includes('node_modules/animejs')) return 'anime';
          if (id.includes('node_modules/temml')) return 'temml';
          return undefined;
        },
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    testTimeout: 20000,
  },
});
