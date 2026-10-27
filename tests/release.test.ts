import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { parseVersion, stampVersion } from '../scripts/set-version.mjs';

describe('Release pipeline (I1)', () => {
  it('reads release versions from tags', () => {
    expect(parseVersion('v1.2.3')).toBe('1.2.3');
    expect(parseVersion('0.10.0-beta.2')).toBe('0.10.0-beta.2');
    expect(parseVersion('main')).toBeNull();
    expect(parseVersion('v1.2')).toBeNull();
    expect(parseVersion(undefined)).toBeNull();
  });

  it('stamps only the top-level version and keeps the file as written', () => {
    const text = fs.readFileSync('desktop/package.json', 'utf8');
    const out = stampVersion(text, '9.8.7');
    expect(JSON.parse(out).version).toBe('9.8.7');
    expect(JSON.parse(out).build).toEqual(JSON.parse(text).build);
    expect(out.split('\n').length).toBe(text.split('\n').length);
    expect(() => stampVersion('{}', '1.0.0')).toThrow();
  });

  it('builds on Windows and publishes from tags', () => {
    const ci = fs.readFileSync('.github/workflows/ci.yml', 'utf8');
    const win = fs.readFileSync('.github/workflows/windows-build.yml', 'utf8');
    const rel = fs.readFileSync('.github/workflows/release.yml', 'utf8');
    expect(ci).toMatch(/uses: \.\/\.github\/workflows\/windows-build\.yml/);
    expect(win).toMatch(/runs-on: windows-latest/);
    for (const step of ['npm run qa:windows', 'npm run test:desktop', 'node build/dist.cjs --publish']) expect(win).toContain(step);
    expect(rel).toMatch(/tags: \['v\*\.\*\.\*'\]/);
    expect(rel).toMatch(/publish: true/);
    const pub = JSON.parse(fs.readFileSync('desktop/package.json', 'utf8')).build.publish[0];
    expect(pub).toMatchObject({ provider: 'github', owner: 'LasaKaru', repo: 'Helaarrow' });
  });
});
