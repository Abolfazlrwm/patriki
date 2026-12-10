# patriki Documentation

- **Start here:** [PHASE_1_REPORT.md](PHASE_1_REPORT.md) for the current state of the code; [EXECUTIVE_SUMMARY.md](EXECUTIVE_SUMMARY.md) (5 minutes) and [PHASE_0_REPORT.md](PHASE_0_REPORT.md) (20 minutes) for the research and design behind it.
- **Presenting Phase 0:** slide decks in [presentation/](presentation/README.md) (English and Persian, HTML with speaker notes, and PDF).

## Reading paths

| Audience | Recommended order |
|---|---|
| Decision-makers | [EXECUTIVE_SUMMARY.md](EXECUTIVE_SUMMARY.md) → [PHASE_0_REPORT.md](PHASE_0_REPORT.md) §3–7 → [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md) |
| Product and design | [PROJECT_PLAN.md](PROJECT_PLAN.md) → [REFERENCE_PROJECTS.md](REFERENCE_PROJECTS.md) §D → [GAME_CATALOG.md](GAME_CATALOG.md) → [UI_GUIDELINES.md](UI_GUIDELINES.md) |
| Engineers | [ARCHITECTURE.md](ARCHITECTURE.md) → [GAME_SDK.md](GAME_SDK.md) → [HYBRID_NETWORKING.md](HYBRID_NETWORKING.md) → [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) → [TECH_STACK_DECISIONS.md](TECH_STACK_DECISIONS.md) → [adr/](adr/README.md) |
| Security and compliance | [SECURITY.md](SECURITY.md) → [LICENSE_AUDIT.md](LICENSE_AUDIT.md) → [SOURCES.md](SOURCES.md) |
| Quality assurance | [TESTING_STRATEGY.md](TESTING_STRATEGY.md) → [TRACEABILITY.md](TRACEABILITY.md) |

## Document map

### Required Phase 0 deliverables

| # | Document | Purpose |
|---|---|---|
| 1 | [PROJECT_PLAN.md](PROJECT_PLAN.md) | Vision, scope, principles, governance and label conventions |
| 2 | [REPOSITORY_AUDIT.md](REPOSITORY_AUDIT.md) | In-depth audit of PlotaGame (20 topics + reuse assessment) |
| 3 | [REFERENCE_PROJECTS.md](REFERENCE_PROJECTS.md) | Open Party Lab, Poly Arena, Playhouse and the Plato catalog |
| 4 | [TECH_STACK_DECISIONS.md](TECH_STACK_DECISIONS.md) | Version pins, decision records D-01…D-31, per-technology evaluation, platform deep dives |
| 5 | [ARCHITECTURE.md](ARCHITECTURE.md) | System, client and server architecture; monorepo; dependency rules; social architecture; quality targets |
| 6 | [GAME_SDK.md](GAME_SDK.md) | Game SDK contracts (type-checked TypeScript proposals) |
| 7 | [HYBRID_NETWORKING.md](HYBRID_NETWORKING.md) | Online, LAN and offline execution modes |
| 8 | [GAME_CATALOG.md](GAME_CATALOG.md) | Initial games, future candidates and implementation order |
| 9 | [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) | Conceptual data model and backend security |
| 10 | [SECURITY.md](SECURITY.md) | Threat model and classified risk register |
| 11 | [LICENSE_AUDIT.md](LICENSE_AUDIT.md) | Licenses of references, dependencies, fonts, algorithms and content |
| 12 | [UI_GUIDELINES.md](UI_GUIDELINES.md) | Visual identity, verified color tokens, typography, layouts, RTL/LTR |
| 13 | [TESTING_STRATEGY.md](TESTING_STRATEGY.md) | Test pyramid, multiplayer/LAN testing, release gates |
| 14 | [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md) | Phases, spikes, exit criteria, decision deadlines |
| 15 | [PHASE_0_REPORT.md](PHASE_0_REPORT.md) | Inspected, verified, decided; risks; open questions; Phase 1 checklist |

### Phase 1 documents

| Document | Purpose |
|---|---|
| [PHASE_1_REPORT.md](PHASE_1_REPORT.md) | What Phase 1 built, tested and could not test; evidence, open items and handoff |
| [phase-1/IMPLEMENTATION_BASELINE.md](phase-1/IMPLEMENTATION_BASELINE.md) | Repository and tool audit at the start of Phase 1 |
| [phase-1/DECISION_LOG.md](phase-1/DECISION_LOG.md) | Every implementation decision taken in Phase 1 |
| [SETUP.md](SETUP.md) | Installing, running and building |
| [TESTING.md](TESTING.md) | Test suites and how to run them |
| [spikes/README.md](spikes/README.md) | Results of spikes SP-01 to SP-09 |
| [ASSET_REGISTER.md](ASSET_REGISTER.md) | Sources and licenses of non-code assets |

### Supplementary material

| Document | Purpose |
|---|---|
| [EXECUTIVE_SUMMARY.md](EXECUTIVE_SUMMARY.md) | Two-page summary for decision-makers |
| [adr/](adr/README.md) | Nine architecture decision records with alternatives and consequences |
| [SOURCES.md](SOURCES.md) | Evidence register: every source, what it verified, and inaccessible resources |
| [TRACEABILITY.md](TRACEABILITY.md) | Mapping of every Phase 0 brief requirement to the documents |
| [GLOSSARY.md](GLOSSARY.md) | Terms with Persian equivalents for UI vocabulary |
| [presentation/](presentation/README.md) | Slide decks (English and Persian) with speaker notes, their theme and build instructions |
| [../README.fa.md](../README.fa.md) | Persian overview of the project and Phase 0 |

## Conventions

- **Labels:** **Verified**, **Recommended**, **Assumption**, **Open Question**, **Risk** ([definitions](PROJECT_PLAN.md#label-conventions)).
- **Identifiers:**
  - `D-xx` decisions;
  - `Q-xx` open questions;
  - `SP-xx` spikes;
  - `TR-xx` technical risks;
  - `S-C/H/M/Lx` security risks;
  - `S-xx` and `X-xx` sources (primary and secondary).
- **Language:** the documents use US English. Persian appears only in UI vocabulary, the Persian overview and the Persian deck.

## Verifying the documentation

```bash
node tools/docs-qa/check-docs.mjs     # fast, no dependencies
node tools/docs-qa/run-all.mjs        # full suite with pinned tools; add --external for external links
```

`check-docs.mjs` checks links, anchors, identifiers and Persian text (code points and zero-width non-joiners). `run-all.mjs` adds markdownlint, cspell, Mermaid parsing and the TypeScript type-check of the SDK proposals; see [tools/docs-qa/README.md](../tools/docs-qa/README.md) and [TESTING_STRATEGY.md §12](TESTING_STRATEGY.md#12-documentation-quality-checks-in-use-since-phase-0). To rebuild the slide decks, run `node tools/presentation/build-decks.mjs` ([details](presentation/README.md#building)).
