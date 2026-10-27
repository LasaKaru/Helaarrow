# Make a SELF-SIGNED test certificate to try the signing pipeline (I3).
# Windows does not trust it, so SmartScreen still warns: it is only for testing.
# Run in PowerShell:  powershell -ExecutionPolicy Bypass -File desktop\make-test-cert.ps1
$ErrorActionPreference = 'Stop'
$password = Read-Host -AsSecureString 'Password for the test .pfx'
$cert = New-SelfSignedCertificate -Type CodeSigningCert -Subject 'CN=HelaO2 (test)' `
  -KeyAlgorithm RSA -KeyLength 3072 -HashAlgorithm SHA256 `
  -CertStoreLocation Cert:\CurrentUser\My -NotAfter (Get-Date).AddYears(2)
$out = Join-Path $PSScriptRoot 'helao2-test.pfx'
Export-PfxCertificate -Cert $cert -FilePath $out -Password $password | Out-Null
Write-Host "Test certificate: $out (thumbprint $($cert.Thumbprint))"
Write-Host 'Put these in desktop\signing.env:'
Write-Host '  HELARROW_SIGN=pfx'
Write-Host "  HELARROW_SIGN_PFX=$out"
Write-Host '  HELARROW_SIGN_PASSWORD=<the password you typed>'
Write-Host '  HELARROW_SIGN_VERIFY=0'
