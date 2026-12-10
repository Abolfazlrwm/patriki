# Documentation quality checks

These scripts test the patriki documentation the way code is tested. They were used throughout the Phase 0 review, and the Phase 1 CI docs job runs the same suite ([PHASE_0_REPORT.md §7](../../docs/PHASE_0_REPORT.md#7-phase-1-implementation-checklist), item A7).

## Quick start

```bash
node tools/docs-qa/check-docs.mjs            # fast; no dependencies
node tools/docs-qa/run-all.mjs               # full suite
node tools/docs-qa/run-all.mjs --external    # full suite plus external links (needs network)
```

Requirements: Node.js 24.15 or later (the project baseline). The first `run-all.mjs` run installs the pinned tools below into `.cache/docs-qa/`, which is git-ignored, and needs network access once. Every script exits with a non-zero status when a check fails.

## What each check covers

| Script | Checks | Files |
|---|---|---|
| `check-docs.mjs` | Relative links and heading anchors (GitHub slug rules); every referenced identifier (`D-`, `Q-`, `SP-`, `TR-`, security `S-`, source `S-`, `X-`) is defined in its owning document; Persian code points (`ی`, `ک`) and zero-width non-joiners in verb prefixes and plural or comparative suffixes; with `--external`, every external link answers (401, 403 and 429 are listed for a manual browser check) | `README*.md`, `docs/**/*.md`, `tools/**/*.md` |
| `markdownlint.jsonc` | Markdown structure (markdownlint-cli2; line length off, small HTML allowed) | READMEs, `docs/*.md`, `docs/adr/*.md`, presentation READMEs, `tools/**/*.md` (the slide sources are excluded because they contain Marp directives) |
| `cspell.json` | US English spelling; product names, game titles and technical terms are listed in `words` | `README.md`, `docs/**/*.md`, `tools/**/*.md`, `tools/**/*.mjs` (Persian text, code and URLs are ignored) |
| `validate-mermaid.mjs` | Every `mermaid` block parses with the Mermaid parser | `README*.md`, `docs/**/*.md` |
| `check-sdk-types.mjs` | The TypeScript proposals in `docs/GAME_SDK.md` compile together under `--strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` | `docs/GAME_SDK.md` |
| `run-all.mjs` | Installs the pinned tools and runs all of the above | — |

## Pinned tool versions

| Tool | Version | License |
|---|---|---|
| markdownlint-cli2 | 0.24.2 | MIT |
| cspell | 10.7.0 | MIT |
| mermaid | 11.17.2 | MIT |
| jsdom | 31.0.1 | MIT |
| typescript | 6.0.3 | Apache-2.0 |
| @standard-schema/spec | 1.1.0 | MIT |
| @types/react | 19.3.3 | MIT |

These are development tools only; nothing from them is distributed with patriki.

## Maintaining the checks

- **New identifier types** are added to the `definitions` table in `check-docs.mjs`, next to the document that defines them.
- **New words:** add genuine names and terms to `words` in `cspell.json`; fix real misspellings instead.
- **Persian rules** are deliberately conservative (few false positives). When adding one, test it against a file with known violations, as was done for the current rules.
- **Wide diagrams:** GitHub scales diagrams to the content width (about 1,000 px). Prefer top-to-bottom layouts or split large diagrams, as in [DATABASE_SCHEMA.md §2](../../docs/DATABASE_SCHEMA.md#2-entity-relationship-overview).
