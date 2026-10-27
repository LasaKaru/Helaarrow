import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
// @ts-expect-error plain ES module script without types
import { checkCode, checkPaths } from '../scripts/qa-windows.mjs';

describe('Windows compatibility (H5)', () => {
  it('flags names, characters, case clashes and lengths Windows cannot handle', () => {
    const r = checkPaths(['public/aux.png', 'a/b:c.txt', 'docs/notes. ', 'src/Hero.ts', 'src/hero.ts', `x/${'a'.repeat(200)}.js`]);
    const text = r.problems.join('\n');
    expect(text).toMatch(/reserved name.*aux\.png/);
    expect(text).toMatch(/forbids.*b:c/);
    expect(text).toMatch(/space or dot/);
    expect(text).toMatch(/only by case.*Hero\.ts/);
    expect(text).toMatch(/too long/);
    expect(checkPaths(['src/main.ts', 'public/brand/helao2.webp']).problems).toEqual([]);
  });

  it('flags code that only breaks on Windows', () => {
    expect(checkCode('a.cjs', 'const d = process.env.HOME + "/x"')).toHaveLength(1);
    expect(checkCode('b.ts', "if (!file.startsWith(root + '/')) deny();")).toHaveLength(1);
    expect(checkCode('c.ts', "fs.writeFileSync('/tmp/x', s)")).toHaveLength(1);
    expect(checkCode('d.ts', 'if (!file.startsWith(root + path.sep)) deny();')).toHaveLength(0);
    // I1: both of these silently broke scripts on Windows.
    expect(checkCode('e.mjs', "const root = path.dirname(new URL(import.meta.url).pathname);")).toHaveLength(1);
    expect(checkCode('f.mjs', 'if (import.meta.url === `file://${process.argv[1]}`) main();')).toHaveLength(1);
    expect(checkCode('g.mjs', 'const root = path.dirname(fileURLToPath(import.meta.url));')).toHaveLength(0);
  });

  it('the repository itself passes', () => {
    const files = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter(Boolean);
    expect(checkPaths(files).problems).toEqual([]);
  });
});
