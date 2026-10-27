import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sign = require('../desktop/build/sign.cjs');
const dist = require('../desktop/build/dist.cjs');

const deps = { findSigntool: () => 'C:\\SDK\\signtool.exe', pfxFile: (v: string) => v };

describe('Windows code signing (I3)', () => {
  it('reads signing.env files', () => {
    const env = sign.parseEnvFile('# comment\nHELARROW_SIGN=store\r\nHELARROW_SIGN_SHA1 = "ab cd"\nbroken line\nEMPTY=\n');
    expect(env).toEqual({ HELARROW_SIGN: 'store', HELARROW_SIGN_SHA1: 'ab cd', EMPTY: '' });
  });

  it('lets real environment variables win over the file, and ignores empty ones', () => {
    const file = `${fs.mkdtempSync('/tmp/helarrow-sign-test-')}/signing.env`;
    fs.writeFileSync(file, 'HELARROW_SIGN=pfx\nHELARROW_SIGN_PFX=a.pfx\n');
    expect(sign.signingEnv({ HELARROW_SIGN: 'store', HELARROW_SIGN_PFX: '' }, file)).toMatchObject({ HELARROW_SIGN: 'store', HELARROW_SIGN_PFX: 'a.pfx' });
    expect(sign.signingEnv({}, `${file}.missing`)).toEqual({});
  });

  it('is off unless a mode is chosen, and rejects unknown modes', () => {
    expect(sign.mode({})).toBe('off');
    expect(sign.signCommand('a.exe', {})).toBeNull();
    expect(() => sign.mode({ HELARROW_SIGN: 'magic' })).toThrow(/not one of/);
  });

  it('says what each mode still needs', () => {
    expect(sign.missing({ HELARROW_SIGN: 'store' })).toEqual(['HELARROW_SIGN_SHA1']);
    expect(sign.missing({ HELARROW_SIGN: 'azure' })).toHaveLength(3);
    expect(sign.missing({ HELARROW_SIGN: 'azure', CI: 'true', AZURE_TRUSTED_SIGNING_ENDPOINT: 'e', AZURE_TRUSTED_SIGNING_ACCOUNT: 'a', AZURE_TRUSTED_SIGNING_PROFILE: 'p' }))
      .toEqual(['AZURE_TENANT_ID + AZURE_CLIENT_ID + AZURE_CLIENT_SECRET']);
    expect(sign.missing({ HELARROW_SIGN: 'command', HELARROW_SIGN_COMMAND: 'smctl sign' })).toEqual(['{file} in HELARROW_SIGN_COMMAND']);
    expect(() => sign.signCommand('a.exe', { HELARROW_SIGN: 'pfx' }, deps)).toThrow(/needs HELARROW_SIGN_PFX/);
  });

  it('signs with a store certificate (USB token) by thumbprint, SHA-256 and a timestamp', () => {
    const c = sign.signCommand('C:\\out\\HELARROW.exe', { HELARROW_SIGN: 'store', HELARROW_SIGN_SHA1: 'ab cd ef' }, deps);
    expect(c.cmd).toBe('C:\\SDK\\signtool.exe');
    expect(c.args).toEqual(expect.arrayContaining(['sign', '/fd', 'sha256', '/tr', 'http://timestamp.digicert.com', '/td', 'sha256', '/sha1', 'ABCDEF']));
    expect(c.args.at(-1)).toBe('C:\\out\\HELARROW.exe');
    expect(sign.signCommand('a.exe', { HELARROW_SIGN: 'store', HELARROW_SIGN_SHA1: 'x', HELARROW_SIGN_MACHINE: '1' }, deps).args).toContain('/sm');
  });

  it('signs with a .pfx and its password', () => {
    const c = sign.signCommand('a.exe', { HELARROW_SIGN: 'pfx', HELARROW_SIGN_PFX: 'k.pfx', HELARROW_SIGN_PASSWORD: 'pw' }, deps);
    expect(c.args).toEqual(expect.arrayContaining(['/f', 'k.pfx', '/p', 'pw']));
  });

  it('signs with Azure Trusted Signing, installing the module when it is missing', () => {
    const c = sign.signCommand("C:\\it's\\a.exe", {
      HELARROW_SIGN: 'azure', AZURE_TRUSTED_SIGNING_ENDPOINT: 'https://eus.codesigning.azure.net/', AZURE_TRUSTED_SIGNING_ACCOUNT: 'helao2', AZURE_TRUSTED_SIGNING_PROFILE: 'public',
    }, deps);
    expect(c.cmd).toBe('powershell.exe');
    const script = c.args.at(-1);
    expect(script).toMatch(/Install-Module -Name TrustedSigning/);
    expect(script).toMatch(/Invoke-TrustedSigning -Endpoint 'https:\/\/eus\.codesigning\.azure\.net\/' -CodeSigningAccountName 'helao2' -CertificateProfileName 'public'/);
    expect(script).toContain("-Files 'C:\\it''s\\a.exe'");
    expect(script).toContain('http://timestamp.acs.microsoft.com');
  });

  it('runs any vendor command with the file in place of {file}', () => {
    const c = sign.signCommand('a b.exe', { HELARROW_SIGN: 'command', HELARROW_SIGN_COMMAND: 'smctl sign --input {file}' }, deps);
    expect(c.shell).toMatch(/^smctl sign --input ['"]a b\.exe['"]$/);
  });

  it('finds the newest signtool.exe in the Windows SDK', () => {
    const found = sign.findSigntool({}, (p: string) => !p.includes('10.0.26100.0'), () => ['10.0.17763.0', '10.0.22621.0', '10.0.26100.0', 'arm64']);
    expect(found).toBe('C:\\Program Files (x86)\\Windows Kits\\10\\bin\\10.0.22621.0\\x64\\signtool.exe');
    expect(sign.findSigntool({ SIGNTOOL_PATH: 'D:\\st.exe' })).toBe('D:\\st.exe');
    expect(sign.findSigntool({}, () => false, () => { throw new Error('no sdk'); })).toBe('signtool.exe');
  });

  it('pins the update publisher only for signed builds', () => {
    expect(dist.builderArgs({}, 'never')).toEqual(['--win', 'nsis', '--x64', '--publish', 'never']);
    expect(dist.builderArgs({ HELARROW_PUBLISHER: 'HelaO2' })).not.toContain('-c.win.signtoolOptions.publisherName=HelaO2');
    expect(dist.builderArgs({ HELARROW_SIGN: 'store', HELARROW_SIGN_SHA1: 'x', HELARROW_PUBLISHER: 'HelaO2' }, 'always')).toContain('-c.win.signtoolOptions.publisherName=HelaO2');
  });

  it('is wired into the build, the .bat and CI, and keeps secrets out of git', () => {
    const win = JSON.parse(fs.readFileSync('desktop/package.json', 'utf8')).build.win;
    expect(win.signtoolOptions).toEqual({ sign: './build/sign.cjs', signingHashAlgorithms: ['sha256'] });
    expect(fs.readFileSync('.gitignore', 'utf8')).toMatch(/desktop\/signing\.env/);
    expect(fs.readFileSync('.gitattributes', 'utf8')).toMatch(/\*\.bat text eol=crlf/);
    const bat = fs.readFileSync('build-windows.bat', 'utf8');
    expect(bat).toContain('node build\\dist.cjs');
    const ci = fs.readFileSync('.github/workflows/windows-build.yml', 'utf8');
    expect(ci).toContain("HELARROW_SIGN: ${{ inputs.sign && vars.HELARROW_SIGN || 'off' }}");
    expect(ci).toContain('node build/dist.cjs');
    expect(fs.readFileSync('.github/workflows/release.yml', 'utf8')).toMatch(/sign: true/);
  });
});
