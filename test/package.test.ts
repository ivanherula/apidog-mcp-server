import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  bin: Record<string, string>;
  files: string[];
};

describe('package.json', () => {
  // npm 11.21 publishes a bin path that starts with "./" as invalid and drops it, which leaves `npx` with no command.
  it('writes bin paths the way npm publishes them', () => {
    for (const [name, path] of Object.entries(pkg.bin)) {
      expect({ name, path }).toEqual({ name, path: path.replace(/^\.\//, '') });
      expect(path.startsWith('build/')).toBe(true);
    }
  });

  it('ships the folder the bin points to', () => {
    expect(pkg.files).toContain('build');
  });
});
