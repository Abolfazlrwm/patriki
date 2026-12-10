# Windows code signing setup

**Current status: patriki releases are unsigned.** No code-signing certificate exists for the
project. Windows SmartScreen shows "Windows protected your PC" for the installers, and the
publisher appears as "Unknown publisher". Nothing in this repository creates, contains or
simulates a certificate. This guide explains what the repository owner needs to obtain and how
the release workflow uses it once it exists.

## 1. What gets signed

When a certificate is configured, `tauri build` signs (Tauri 2, `bundle.windows` settings):

- the application executable `patriki-desktop.exe`,
- the NSIS installer `patriki_<version>_x64-setup.exe` and its embedded uninstaller,
- the MSI installer `patriki_<version>_x64_en-US.msi`.

`tools/release/package-windows.ps1 -RequireSignature` then refuses to stage the release unless
both installers, the executable **inside** each installer and the NSIS uninstaller have a
**valid, timestamped** Authenticode signature (and, with `-ExpectedPublisher`, a matching signer
subject). It reads the MSI payload from an administrative extraction and the NSIS payload from a
temporary current-user install that it removes again.

The loose `target/release/patriki-desktop.exe` is **not** a release artifact and is not checked:
Tauri signs the executable before each bundle step and modifies the loose copy afterwards, so it
reports "NotSigned" even in a correctly signed build.

### How the signing path was checked (0.3.1)

Without a trusted certificate, the pipeline was exercised once on the development PC with a
throwaway self-signed certificate (subject "patriki signing pipeline TEST ONLY (untrusted)",
valid for one day, deleted from the certificate store right after the build; the test-signed
files were discarded and the release was rebuilt unsigned):

- `tauri build --config <thumbprint config>` signed and timestamped (DigiCert timestamp server)
  both installers, the executable inside each, the NSIS uninstaller and the NSIS plugin DLLs.
- `package-windows.ps1 -RequireSignature` **rejected** the build (`UnknownError`: untrusted root),
  as it must for a certificate Windows does not trust.
- A copy of the script that also accepted the untrusted root passed every payload check, which
  confirms the extraction and the temporary-install mechanics.

The workflow's secret-import step has not run on GitHub yet: no certificate secrets exist.

## 2. Certificate requirements

| Requirement | Detail |
| --- | --- |
| Type | Code-signing certificate from a CA trusted by Windows (OV or EV), or a cloud signing service such as Azure Trusted Signing |
| Extended key usage | Code Signing (`1.3.6.1.5.5.7.3.3`); the workflow checks it |
| Subject | The legal identity that should appear as publisher. It cannot be "patriki contributors" unless that is a registered legal entity; an individual or organization name is required by the CA |
| Key storage | Since June 2023, CA/Browser Forum rules require new code-signing keys to live in a hardware security module or token. A plain exportable `.pfx` is therefore usually **not** available for new certificates; cloud HSM signing (Azure Trusted Signing, a CA's cloud signing, or a KMS-backed signer) is the practical CI option |
| Timestamp | RFC 3161 timestamp server of the CA, so signatures stay valid after the certificate expires |
| SmartScreen | Signing establishes the publisher identity. SmartScreen reputation still builds up over downloads; an unknown new certificate can still trigger warnings at first |

Do **not** use a self-signed certificate for releases: Windows does not trust it, it hides nothing
from SmartScreen and it would misrepresent the publisher.

## 3. Option A — exportable PFX certificate (supported by the workflow today)

Only possible if the CA issues an exportable key (older certificates, some OV offerings).

1. Export the certificate with its private key as `signing.pfx`, protected by a strong password.
2. Base64-encode it locally, without printing it to a shared terminal log:

   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes('signing.pfx')) | Set-Clipboard
   ```

3. In GitHub → Settings → Environments, create the environment `release` and add required
   reviewers. Add these **environment secrets**:

   | Secret | Value |
   | --- | --- |
   | `WINDOWS_CERTIFICATE` | the base64 text of `signing.pfx` |
   | `WINDOWS_CERTIFICATE_PASSWORD` | the PFX password |

   And these **environment variables** (not secret):

   | Variable | Value |
   | --- | --- |
   | `WINDOWS_TIMESTAMP_URL` | the CA's RFC 3161 timestamp URL (default `http://timestamp.digicert.com`) |
   | `WINDOWS_PUBLISHER` | text that must appear in the signer subject, for example the organization name |

4. Delete the local `signing.pfx` copy and the clipboard contents after uploading.

The release workflow (`.github/workflows/release.yml`) then:

1. decodes the secret into a temporary file, imports it into the runner's `CurrentUser\My` store
   and deletes the file immediately;
2. checks for a private key and the Code Signing usage;
3. passes only the **thumbprint**, `sha256` and the timestamp URL to `tauri build --config`;
4. verifies the signatures with `package-windows.ps1 -RequireSignature -ExpectedPublisher`;
5. removes the certificate from the runner store, even when a step failed.

The certificate and password are never written to the repository, the build artifacts or the logs
(GitHub masks secret values; the workflow prints only the subject and expiry date).

## 4. Option B — cloud / HSM signing (recommended for new certificates)

Tauri supports a custom `bundle.windows.signCommand` in which `%1` is replaced by the file to
sign. For Azure Trusted Signing the command invokes Microsoft's signing client with the account,
profile and endpoint, authenticated through an Azure service principal or GitHub OIDC federation.

The workflow does not implement Option B yet because no account exists to test it against. To add
it: create the signing account and certificate profile, store the non-secret identifiers as
environment variables and the client credentials (or an OIDC federation) as secrets of the
`release` environment, generate a Tauri config with `signCommand` instead of
`certificateThumbprint` in the "Import the code-signing certificate" step, and keep the
`-RequireSignature` verification unchanged.

## 5. Local development builds

Nothing changes for contributors: `pnpm build:desktop` builds **unsigned** binaries and
installers, because `tauri.conf.json` contains no signing settings. To sign a local build with a
certificate installed in your own certificate store:

```powershell
'{"bundle":{"windows":{"certificateThumbprint":"<THUMBPRINT>","digestAlgorithm":"sha256","timestampUrl":"<TIMESTAMP_URL>"}}}' |
  Set-Content -Encoding utf8 $env:TEMP\tauri.signing.json
pnpm --filter @patriki/desktop exec tauri build --config $env:TEMP\tauri.signing.json
```

Never commit a thumbprint-bearing config, a `.pfx`, a password or a signing log.

## 6. Verifying a signed release

```powershell
Get-AuthenticodeSignature .\patriki_<version>_x64-setup.exe | Format-List Status, SignerCertificate, TimeStamperCertificate
& "${env:ProgramFiles(x86)}\Windows Kits\10\bin\<sdk>\x64\signtool.exe" verify /pa /all /v .\patriki_<version>_x64-setup.exe
```

`Status` must be `Valid`, the signer must be the expected publisher and a timestamp must be
present. Users can also open the file's Properties → Digital Signatures.

## 7. What remains for the owner

1. Decide the legal publisher identity (individual or organization).
2. Buy a code-signing certificate or set up a cloud signing service in that name.
3. Configure the `release` environment secrets and variables (section 3 or 4).
4. Run the release workflow and check the `-RequireSignature` step output before announcing a
   signed release.
