# Patriki 0.7.0 release workflow

[Release workflow](../../.github/workflows/release.yml) · [Publisher](../../tools/release/publish-prerelease.sh) · [Release report](PATRIKI_0.7.0_FINAL_RELEASE_REPORT.md) · [نصب فارسی](RELEASE_NOTES_0.7.0.fa.md)

## Identity and approval

Only `Abolfazlrwm/patriki` is the upstream. The tag target must be the reviewed, tested commit on `main`, not a PR head, a synthetic merge or a previous installer. Fetch without replacing tags. Compare the remote main, both PR heads and [original protected assets](PATRIKI_0.7.0_PRE_RELEASE_SNAPSHOT.md). Preserve each merge commit, tag object, historical release and binary. Stop on unexpected changes. No public game service is installed or deployed by this process.

Normal order: verify every PR 8 check, merge PR 8 without removing its branch, then change the base of PR 9 to the new main. Check ancestry, changed paths and the new synthetic merge tree. Require fresh CI before merging PR 9, then verify the two parents and tree of the resulting main commit. Repeat CI on that exact commit. No force update, squash, branch protection override or signature substitute.

The original approval line in the release report remains mandatory on a release tag. It is a minimum readiness gate, not permission to publish stable builds. This release additionally requires the exact official approval line, repository owner as both actor and triggering actor, annotated tag subject, current main tip, and a successful manual rehearsal of that same main SHA in this workflow. All other version tags retain the pre-release policy. An existing published pre-release cannot be converted by this job. No manually created GitHub Release should race the single publisher.

## Rehearsal and build inputs

1. From a clean checkout, confirm `git rev-parse HEAD` equals the GitHub main tip and `node tools/release/check-version.mjs v0.7.0` succeeds. Review the English and Persian notes and all open risk items. No signing material goes into Git or logs. See [Windows signing](CODE_SIGNING_SETUP.md).
2. Use `gh workflow run release.yml --ref main --repo Abolfazlrwm/patriki` once. Record the resulting run ID and confirm its `head_sha` and branch. This is the release candidate: no extra tag, version change or draft. The publication job is deliberately excluded on dispatch. A failed or skipped build, required test or assembly job is a stop condition.
3. The shared [CI](../../.github/workflows/ci.yml) uses a frozen lockfile, isolated PostgreSQL and Redis, tests, service images, migration comparisons from 0.3.0, 0.3.1 and 0.5.0, web and server builds, LAN network namespaces, browser and documentation checks. Desktop and Android reuse the normal project workflows. The Windows release job uses the release environment and checks its exact installers. Native release jobs do not restore old desktop build directories. Tools include the repository Node and pnpm versions, locked Rust dependencies, Tauri CLI, JDK 21 and the pinned Android NDK. GitHub runner images and Rust stable can change: reproduce the process, not a promise of byte-identical repeat builds.
4. Compare the verified archive with the four platform manifests and download its bytes through authenticated Actions access before tagging. Check the archive digest, each enclosed digest, size, package identity and installation evidence. A successful check does not turn an unsigned APK into an installable Android application. Never substitute files from this run for tag-built packages.

## Seven-file contract

| Target | Evidence required before assembly |
| --- | --- |
| Windows x64 NSIS and MSI | File and registry versions, per-user and machine installation, upgrades from pinned official assets, ordinary-user WebView profile, uninstall, directory isolation, checksums, signature verification if configured |
| Linux x86-64 DEB, RPM and AppImage | Package metadata, matching executable architecture and build ID, installed Debian offline and online checks. Do not call extraction an installation. |
| macOS DMG | Image checksum, mounted copy, application ID, version, architecture, launch, offline match and normal quit |
| Android release APK | Release mode, R8 output, non-debug manifest, version, local-network permissions, QR chunks, four ELF and JNI pairs, alignment, absence of maps, explicitly unsigned inspection payload |

The read-only assembly job rejects extra paths, links, empty files, non-matching digests and unexpected names. It writes `SHA256SUMS.txt` for precisely seven packages and transfers its own digest as a job output. A tag build runs all of these steps again. It does not fetch older build outputs to publish.

## Authorized publication only

Once all the above is confirmed and the tag and release do not already exist, the owner can make one annotated `v0.7.0` tag. Subject: `Patriki 0.7.0 — Play Pavilion`. The body must contain `Candidate-Run:` followed by a space and the successful rehearsal ID on its own line. Check the tag object and its peeled commit locally and remotely. Push only this tag, without force. A plain main push, manual rehearsal or other tag cannot trigger the official exception.

The only job with write access is the tag publisher. It rechecks the tag object and archive against the assembly digest, creates a draft with the bilingual notes, versioned SHA, run link, file sizes and hashes, then downloads the draft assets. It publishes only an exact draft and verifies public metadata, anonymous downloads and the manifest again. Recheck the public assets independently from a different client. Save the run IDs and tag object in the delivery record; these cannot be known inside the source commit itself.

## Stop and recovery

If a prerequisite fails, keep the tag absent. If a tagged run fails, do not move its tag, replace an uploaded file, bypass a gate or publish manually. Inspect the failing job. Retry a transient failure only against the same commit and the same approved artifacts. A new source change, new signature or incompatible draft requires a separately reviewed version and decision. A Windows signature is optional when the lack of a certificate is disclosed. Android signing is not supplied: use the unsigned test-only artifact solely for inspection. A signed mobile rollout requires a separate authorization, key custody and device qualification.
