import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { studioApiPlugin } from './vite/studioApiPlugin';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  plugins: [studioApiPlugin(rootDir)],
  resolve: {
    alias: {
      '@domain': path.resolve(rootDir, 'src/domain'),
      '@application': path.resolve(rootDir, 'src/application'),
      '@infrastructure': path.resolve(rootDir, 'src/infrastructure'),
      '@presentation': path.resolve(rootDir, 'src/presentation'),
      '@main': path.resolve(rootDir, 'src/main'),
      '@shared': path.resolve(rootDir, 'src/shared'),
    },
  },
  server: {
    host: true,
    port: 3000,
    strictPort: false,
  },
  preview: {
    host: true,
    port: 4173,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      input: {
        main: path.resolve(rootDir, 'index.html'),
        studio: path.resolve(rootDir, 'studio.html'),
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.spec.ts'],
    exclude: ['node_modules', 'dist', 'exemplos', 'vendor'],
    clearMocks: true,
  },
});
