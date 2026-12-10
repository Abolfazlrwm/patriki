# Phase 0 presentation

Two decks with the same 18 slides, for a 15–20 minute review of Phase 0: one in English and one in Persian (right-to-left). Each slide has short speaker notes in the deck's language.

| Deck | Source (edit this) | Present | Share or print |
|---|---|---|---|
| English | [patriki-phase0.en.md](patriki-phase0.en.md) | [patriki-phase0.en.html](patriki-phase0.en.html) | [patriki-phase0.en.pdf](patriki-phase0.en.pdf) |
| Persian (فارسی) | [patriki-phase0.fa.md](patriki-phase0.fa.md) | [patriki-phase0.fa.html](patriki-phase0.fa.html) | [patriki-phase0.fa.pdf](patriki-phase0.fa.pdf) |

Supporting files:

- [theme/patriki.css](theme/patriki.css) — the Marp theme, built from the [UI_GUIDELINES.md](../UI_GUIDELINES.md) tokens. Diagrams are HTML components of the theme (`.arch`, `.flow`, `.steps`, `.layers`, `.timeline`), so they stay sharp in the PDF and can be translated.
- [assets/fonts/](assets/fonts/README.md) — Vazirmatn subsets with their license.
- [tools/presentation/build-decks.mjs](../../tools/presentation/build-decks.mjs) — the build script.

## Presenting

Open the HTML file in a current browser. Keep it in this folder: it loads the fonts from `assets/fonts/` and otherwise falls back to system fonts.

| Key | Action |
|---|---|
| Arrow keys, Space, Page Up / Page Down | Previous or next slide |
| Home / End | First or last slide |
| F or F11 | Full screen |
| O | Overview of all slides |
| P | Presenter view in a second window: current and next slide, speaker notes, clock and timer |

The PDF files have 18 pages each, 16:9 (960 × 540 pt), with fonts embedded. **Known limitation:** in the Persian PDF, copied text comes out as Arabic presentation forms in visual order, a limitation of how Chromium writes Arabic-script text to PDF. Copy Persian text from the HTML or Markdown instead.

## Building

Prerequisites: Node.js 20 or later and Microsoft Edge, Google Chrome or Chromium.

```bash
node tools/presentation/build-decks.mjs              # both decks, HTML and PDF
node tools/presentation/build-decks.mjs --only fa    # one deck
node tools/presentation/build-decks.mjs --no-pdf     # HTML only
```

- By default the script runs Marp CLI 4.5.1 through `npx`, which needs network access the first time. Set `MARP_CLI` to use a local installation, and `CHROME_PATH` if the browser is not found.
- **HTML:** Marp CLI renders the Markdown with the theme. For the Persian deck, the script adds a small style so speaker notes are shown right-to-left in Vazirmatn; the theme cannot style notes because they sit outside the slides.
- **PDF:** the script prints the HTML with the browser in headless mode, with background networking disabled and a temporary profile, so no firewall prompt appears. `marp --pdf` is not used: with Edge 158 it failed with "Protocol error (IO.read)" during Phase 0.
- The theme turns Marp's auto-scaling off. With auto-scaling on, Chromium did not print the code on the Game SDK slide (found by the PDF check below).

## Quality checks done in Phase 0

| Check | Result |
|---|---|
| Visual review of every slide in both languages (HTML at 1280 × 720) and of every PDF page rendered with pdf.js | Layout, right-to-left mirroring and fonts correct; one PDF defect found and fixed (empty code block) |
| Contrast of every text/background pair used by the theme (WCAG 2.2) | All 25 pairs pass AA; lowest 4.67:1 (Zafaran 700 on Zafaran 50). Code highlighting uses a dark palette, lowest 6.21:1 (it was 1.41:1 before the fix) |
| Bidirectional text in the Persian deck | Identifiers such as `Q-05` are isolated (`<span class="id">`), so lists of IDs read in the right order; three table rows read in the wrong order before this fix |
| Identifiers and numbers | `node tools/docs-qa/check-docs.mjs` checks every ID on the slides against its defining document; the counts match the documents (59 sources, 31 decisions, 32 security risks, 18 questions, 9 spikes, 9 ADRs) |
| Persian text | Persian `ی` and `ک`, zero-width non-joiners, Persian digits, and the Solar Hijri date ۱۹ آذر ۱۴۰۵ (2026-12-10) |

## Editing rules

1. Keep both decks in step: same slides in the same order, numbers taken from the source documents.
2. Wrap identifiers in `<span class="id">…</span>` (both decks) so they never break at the hyphen and stay isolated in right-to-left text.
3. In Persian, use `ی` (U+06CC), `ک` (U+06A9) and the zero-width non-joiner; keep code, identifiers and product names in Latin script.
4. Use only colors from the theme tokens, and check the contrast of any new text/background pair.
5. Rebuild with the script and run `node tools/docs-qa/check-docs.mjs` before committing.

## Third-party notices

| Component | Where | License |
|---|---|---|
| Vazirmatn (fonts in `assets/fonts/`, embedded in the PDFs) | Bundled | SIL OFL 1.1 ([OFL.txt](assets/fonts/OFL.txt)) |
| Marp CLI 4.5.1 presentation runtime (embedded in the HTML files) | Bundled | MIT; the embedded script links to its license file |
| Marp Core 4.4.0 default theme (imported by the patriki theme) | Bundled as CSS | MIT |
| highlight.js 11.12.0 (syntax highlighting when the HTML is built) | Build tool only, not distributed | BSD-3-Clause |
| pdf.js 5.7.284 (PDF page rendering for the checks) | Local tool only, not distributed | Apache-2.0 |
