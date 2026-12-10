# Asset Register

Every non-code asset that ships with patriki is listed here with its source and license. Nothing enters the repository or a build without an entry. Third-party code dependencies are covered separately by `tools/licenses/check-licenses.mjs` and the generated `THIRD_PARTY_NOTICES.txt`.

Policy (see [LICENSE_AUDIT.md](LICENSE_AUDIT.md)):

- Assets must be original work of the patriki project (Apache-2.0) or carry a license from the dependency allowlist (for fonts: SIL Open Font License 1.1).
- Nothing is copied from PlotaGame, Plato or any other reference project.
- An asset without a verified license is not added, even temporarily.

| Asset | Where it is used | Source | License | Verified |
|---|---|---|---|---|
| Vazirmatn variable font (Arabic, Latin and Latin Extended subsets) | `apps/web` through `@fontsource-variable/vazirmatn` 5.3.0 | npm package by Fontsource, font by Saber Rastikerdar | OFL-1.1 (license file shipped in the npm package and included in `THIRD_PARTY_NOTICES.txt`) | Yes |
| connect-four board, discs and markers | `games/connect-four/src/renderer/Board.tsx` | Drawn in SVG code by the patriki project | Apache-2.0 | Yes |
| Colour palette and design tokens | `packages/ui/src/styles.css` | patriki project ([UI_GUIDELINES.md](UI_GUIDELINES.md)) | Apache-2.0 | Yes |
| App icon (original geometric mark: two discs on a rounded board) | `apps/desktop/app-icon.svg` and the sizes generated from it in `apps/desktop/src-tauri/icons` (`tauri icon`) | Drawn in SVG by the patriki project | Apache-2.0 | Yes |

Images, sounds and music: none are used in Phase 1.
