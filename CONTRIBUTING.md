# Contributing to patriki

Thank you for helping. patriki is licensed under the [Apache License 2.0](LICENSE); by contributing you agree that your contribution is licensed under it.

## Before you start

1. Set up the repository with [docs/SETUP.md](docs/SETUP.md).
2. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (package boundaries) and, for games, [docs/GAME_SDK.md](docs/GAME_SDK.md).
3. Check [docs/phase-1/DECISION_LOG.md](docs/phase-1/DECISION_LOG.md): decisions recorded there are not reopened in a pull request without a reason.

## Rules that CI enforces

- `pnpm verify` passes: formatting, lint, types, tests, dependency boundaries, licenses, translation parity and the generated game registries.
- Game rules stay pure: no React, network, platform API, clock or `Math.random` in `games/*/src/engine`.
- Packages respect the boundaries in `.dependency-cruiser.cjs`; apps reach games only through the generated registries.
- Every dependency is pinned to an exact version, is at least three days old and passes the license policy. Exceptions need written approval in `tools/licenses/exceptions.json`.
- Every user-facing string exists in Persian and English with the same keys.

## Rules that reviewers enforce

- The client is never trusted: seats come from the session membership, results from the authority.
- Offline and LAN results never reach ratings.
- No secrets, personal data or unlicensed assets in the repository. New assets go into [docs/ASSET_REGISTER.md](docs/ASSET_REGISTER.md).
- Nothing is copied from PlotaGame, Plato or other reference projects.
- Documentation describes the actual behavior; unfinished features are labeled as such.
- Commits are small and explain why; history is not rewritten on shared branches.

## Reporting security problems

See [.github/SECURITY.md](.github/SECURITY.md). Please do not open public issues for vulnerabilities.
