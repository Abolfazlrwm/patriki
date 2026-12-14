# Patriki 0.7.0 — before integration

Read from [GitHub](https://github.com/Abolfazlrwm/patriki) at `2026-12-14T09:13:03+00:00` before changing application code, release settings or either branch. Historical evidence only; this is not a release decision.

- `main`, also the peeled target of `v0.5.0`: `b8be0b1659cf27231604e3fed91a619f8be50c82`. The local main branch was six commits behind and was not used as the base.
- [PR 8](https://github.com/Abolfazlrwm/patriki/pull/8) into `main`: `9e4b99c3142d487ed30657a4bcf1f23a64a43ba5` on `feat/0.6.0-offline-lan`. 11 commits and 126 changed paths.
- [PR 9](https://github.com/Abolfazlrwm/patriki/pull/9) into the LAN branch: `5c99306ca96117e577511df7402b352b0ceb31ca` on `feat/0.7.0-expressive-experience`. 14 further commits and 131 changed paths. The merge bases were exactly the preceding tips. All 19 new LAN paths were present. Stable patch IDs were distinct for all 25 commits. No database migration in the combined delta.
- Both PRs open, clean, non-draft and mergeable. Each reported 13 successful checks. The check-run API matched the exact head on both. No open review threads or automatic merge. The repository permits merge commits. Main reported no protection or active rules; no setting was changed. All checks are treated as mandatory here regardless of the branch policy.

## Original workflow runs

| PR | Workflow | Run | Conclusion |
| --- | --- | --- | --- |
| 8 | `.github/workflows/desktop.yml` | [49103744073](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744073) | success |
| 8 | `.github/workflows/android.yml` | [49103744070](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744070) | success |
| 8 | `.github/workflows/ci.yml` | [49103744069](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744069) | success |
| 9 | `.github/workflows/desktop.yml` | [49205584443](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584443) | success |
| 9 | `.github/workflows/ci.yml` | [49205584440](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584440) | success |
| 9 | `.github/workflows/android.yml` | [49205584437](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584437) | success |

## Existing annotated tags and pre-releases

| Tag | Tag object | Commit | Assets |
| --- | --- | --- | --- |
| `v0.3.0` | `7f6563395115ef09749b31d0a6fc01cd5c630d24` | `af4e7346fe7bf15d8fdbe1d391c09e11d0f24dec` | 3 |
| `v0.3.1` | `ef53b3973f6a0f9e7a5e734f30af3a0682edd677` | `af8e95777cc6ad1e261317f2a22e536322170cdb` | 3 |
| `v0.4.0` | `fd2947e56199d76195a5f75560c99b10b52f9887` | `af97a632745a61e4c43917e8714b779cea6e336b` | 7 |
| `v0.5.0` | `bbd0139cae0cddda093b24f3b335ba12ac9cf645` | `b8be0b1659cf27231604e3fed91a619f8be50c82` | 8 |

No remote `v0.6.0` or `v0.7.0` existed. All four releases were pre-releases. The [original workflow](https://github.com/Abolfazlrwm/patriki/blob/b8be0b1659cf27231604e3fed91a619f8be50c82/.github/workflows/release.yml) had Git blob `31d4783ef1e4fc3155310af2261ccf7331b56893` on main and both feature branches. SHA-256 of the checked-out file: `a002e574071f07d9ab6341018c67ba2c2b82af7efc8c46f89870d9afa62ad90b`. [Original publisher](https://github.com/Abolfazlrwm/patriki/blob/b8be0b1659cf27231604e3fed91a619f8be50c82/tools/release/publish-prerelease.sh).

It accepted version tag pushes or a manual dry run. Publication was tag-only and pre-release only. The validation gates were version, annotated tag, ancestry, bilingual notes and a decision line in the versioned report. CI, both Unix desktop targets, Android and Windows were prerequisites; Windows had optional environment signing. The original Android output was a debug build. The publisher staged checksums, verified a draft, published as a pre-release only, and checked public downloads. No approved Android or Windows signing material was configured at inspection. No secret values were retrieved.
