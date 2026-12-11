import { defineConfig } from 'vitest/config';

// Two builds:
//  • default: the multi-file Claude artifact (dist/). Every URL in the built index.html
//    must be relative ("./assets/..."), never root-absolute.
//  • --mode standalone: one bundle with everything inlined (dist-standalone/), which
//    scripts/inline-standalone.mjs folds into a single torque.html that opens straight
//    from disk in any browser.
export default defineConfig(({ mode }) => {
  const standalone = mode === 'standalone';
  return {
    base: './',
    build: {
      target: 'es2020',
      outDir: standalone ? 'dist-standalone' : 'dist',
      emptyOutDir: true,
      assetsInlineLimit: standalone ? 100_000_000 : 0,
      cssCodeSplit: false,
      modulePreload: standalone ? false : undefined,
      sourcemap: false,
      chunkSizeWarningLimit: standalone ? 4000 : 1200,
      rollupOptions: {
        output: standalone
          ? { inlineDynamicImports: true }
          : {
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
  };
});
