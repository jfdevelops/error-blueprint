import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const declarations = await readFile(
  new URL('./declarations-out/declarations.d.ts', import.meta.url),
  'utf8',
);

assert.doesNotMatch(
  declarations,
  /import\(["']\./,
  'Consumer declarations must reference exported package types instead of relative build paths.',
);
