# Code signing for Windows (I3)

Signing puts **HelaO2** on the installer instead of "Unknown publisher", and lets the auto-updater check that an update really came from you. HELARROW has one signing hook (`desktop/build/sign.cjs`). It is used by `build-windows.bat` on your PC and by GitHub Actions, and it signs the game `.exe`, the uninstaller and the installer.

## 1. Get a certificate

Since June 2023, certificate authorities must keep code-signing keys on hardware: a USB token or a cloud HSM. You will not be handed a plain `.pfx` file any more. Pick one of these:

| Option | Fully automatic on GitHub? | Rough cost | Notes |
| --- | --- | --- | --- |
| **Azure Trusted Signing** (Microsoft) | ✅ yes | about US $10 / month | The easiest and cheapest when you qualify. Microsoft verifies your organisation. At the time of writing it is open to organisations in the US, Canada, the EU and the UK, and to individuals in the US and Canada. Check the current list in the Azure portal. |
| **Cloud signing from a certificate authority** (SSL.com eSigner, DigiCert KeyLocker, Certum SimplySign) | ✅ yes, through `command` mode | about US $150–400 / year | Available worldwide, including Sri Lanka. You get an OV certificate in the name of HelaO2 after a business check. |
| **OV certificate on a USB token** (Sectigo, Certum, GlobalSign…) | ❌ no: the token is in your PC | about US $100–300 / year | Sign on your own PC with `build-windows.bat`. Windows asks for the token PIN. |

**Tips**
- **OV is enough.** Microsoft stopped giving EV certificates instant SmartScreen trust in 2024. Reputation builds up with downloads either way.
- **Steam-only sales** are less affected: games installed by Steam do not normally trigger SmartScreen. Signing still matters for the installer you put on your website and for the auto-updater.
- **Test the pipeline first** with a free self-signed certificate (step 4).

## 2. Easiest: build on your PC with the .bat

1. Install **Node.js 20+** and the **Windows SDK** (for `signtool.exe`; it comes with Visual Studio, or install "Windows SDK" on its own).
2. Copy `desktop\signing.env.example` to `desktop\signing.env` and fill in **one** mode (examples below). This file is git-ignored and never leaves your PC.
3. Double-click **`build-windows.bat`** in the repository folder.

It installs everything, builds the game, builds the installer, signs the game, uninstaller and installer, then checks the signatures. Finally it opens `desktop\dist` with `HELARROW-Setup-<version>.exe`.

To sign a single file instead, drag it onto `desktop\sign-file.bat`. For installers, prefer `build-windows.bat`: it keeps the update file (`latest.yml`) correct.

Check your settings at any time: `cd desktop` then `node build\sign.cjs --check`.

### `signing.env` examples

**USB token (store mode).** Plug the token in, open `certmgr.msc` › Personal › Certificates, and copy the certificate's **Thumbprint**.
```ini
HELARROW_SIGN=store
HELARROW_SIGN_SHA1=0123456789ABCDEF0123456789ABCDEF01234567
HELARROW_PUBLISHER=HelaO2
```

**Azure Trusted Signing.**
```ini
HELARROW_SIGN=azure
AZURE_TRUSTED_SIGNING_ENDPOINT=https://eus.codesigning.azure.net/
AZURE_TRUSTED_SIGNING_ACCOUNT=helao2
AZURE_TRUSTED_SIGNING_PROFILE=helarrow-public
# On your PC: run `az login` once, or fill in a service principal:
AZURE_TENANT_ID=…
AZURE_CLIENT_ID=…
AZURE_CLIENT_SECRET=…
HELARROW_PUBLISHER=HelaO2
```
The first signing installs Microsoft's `TrustedSigning` PowerShell module by itself.

**Cloud signing from a certificate authority (command mode).** `{file}` is replaced by each file to sign.
```ini
HELARROW_SIGN=command
# DigiCert KeyLocker (smctl, with SM_HOST / SM_API_KEY / SM_CLIENT_CERT_FILE set as its docs say):
HELARROW_SIGN_COMMAND=smctl sign --keypair-alias=helao2 --input {file}
# SSL.com eSigner (CodeSignTool):
# HELARROW_SIGN_COMMAND=C:\CodeSignTool\CodeSignTool.bat sign -username=you -password=… -totp_secret=… -input_file_path={file} -override
HELARROW_PUBLISHER=HelaO2
```

**A .pfx file.**
```ini
HELARROW_SIGN=pfx
HELARROW_SIGN_PFX=C:\keys\helao2.pfx
HELARROW_SIGN_PASSWORD=…
```

## 3. Fully automatic: signed releases on GitHub Actions

Pushes always build unsigned. **Releases** (a `v1.2.0` tag, see [RELEASING.md](RELEASING.md)) sign automatically once you set these up under the repository's *Settings › Secrets and variables › Actions*.

| Kind | Name | Value |
| --- | --- | --- |
| Variable | `HELARROW_SIGN` | `azure`, `command` or `pfx` |
| Variable | `HELARROW_PUBLISHER` | The certificate's exact name (CN), e.g. `HelaO2`. Optional, but it makes the updater check signatures. |
| *azure* variables | `AZURE_TRUSTED_SIGNING_ENDPOINT`, `AZURE_TRUSTED_SIGNING_ACCOUNT`, `AZURE_TRUSTED_SIGNING_PROFILE` | From your Trusted Signing account |
| *azure* secrets | `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` | An app registration with the **Trusted Signing Certificate Profile Signer** role on the profile |
| *command* secret | `HELARROW_SIGN_COMMAND` | As above; the tool must also be installed on the runner (add a step to install CodeSignTool or smctl) |
| *pfx* secrets | `HELARROW_SIGN_PFX`, `HELARROW_SIGN_PASSWORD` | The `.pfx` as base64 (`[Convert]::ToBase64String([IO.File]::ReadAllBytes("helao2.pfx"))`), and its password |

A USB token cannot be used on GitHub's machines. With a token, build releases on your PC with `build-windows.bat`, then upload the files from `desktop\dist` (`.exe`, `.blockmap`, `latest.yml`) to the GitHub Release yourself.

If signing is switched on but a setting is missing, or signing fails, the build **fails** instead of quietly shipping an unsigned installer. Every signed build is checked with `signtool verify` before upload.

## 4. Try it with a test certificate

```powershell
powershell -ExecutionPolicy Bypass -File desktop\make-test-cert.ps1
```
It makes `desktop\helao2-test.pfx` (git-ignored) and prints the `signing.env` lines to use, including `HELARROW_SIGN_VERIFY=0`, because Windows does not trust a self-signed certificate. Run `build-windows.bat`: the installer's *Properties › Digital Signatures* tab shows "HelaO2 (test)". SmartScreen still warns, which is expected for a test certificate.

## 5. About `HELARROW_PUBLISHER` and updates

When `HELARROW_PUBLISHER` is set on a signed build, the installed game only accepts updates signed with a certificate of that exact name. Set it once your real certificate is in use, and keep it the same when you renew the certificate (same company name). If the name ever has to change, set both old and new names for a while (`-c.win.signtoolOptions.publisherName` accepts a list), or ship one release without it.
