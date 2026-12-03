import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

function coreSource(file: string) {
  return fileURLToPath(new URL(`../create-error/src/${file}`, import.meta.url));
}

export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@jfdevelops\/create-error\/internal$/,
        replacement: coreSource('internal.ts'),
      },
      {
        find: /^@jfdevelops\/create-error$/,
        replacement: coreSource('index.ts'),
      },
    ],
  },
  test: {
    include: ['test/**/*.test.ts'],
  },
});
