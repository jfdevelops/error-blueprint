import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  dts: true,
  sourcemap: true,
  clean: true,
  minify: false,
  tsconfig: 'tsconfig.build.json',
  unbundle: true,
  fixedExtension: true,
});
