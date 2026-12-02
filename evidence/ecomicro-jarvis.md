# Evidence: Jarvis @ Ecomicro metrics

Internal notes backing the figures in `resume.json` (Jarvis @ Ecomicro). Not rendered in the resume.
Contributor names and repository locations are pseudonymized.

Data extracted on 2026-12-02 from git history (`git log --all --no-merges`) and GitHub PRs (`gh pr list --state all`).
Period: 2026-02 to 2026-09.

Repos (private):
- `jarvis`: main product (Kotlin/Angular)
- `jarvis-compose`: infra
- `arc-editor`: internal tool (TypeScript)
- `icecat-browser`: internal tool (Rust/Svelte)

## ~850 commits/month (all 4 repos, whole team)

| Month | Commits |
|---|---|
| 2026-02 | 634 |
| 2026-03 | 941 |
| 2026-04 | 798 |
| 2026-05 | 629 |
| 2026-06 | 1286 |
| 2026-07 | 910 |
| 2026-08 | 991 |
| 2026-09 | 553 |
| **Total** | **~6 800 (avg ~853/month)** |

Baseline before my arrival (`jarvis` only, Oct 2025 - Jan 2026): ~580 commits/month.

## AI co-authored commits: 0% to 85%+

Measured on `jarvis` via `Co-authored-by: Claude` trailer (underestimates AI usage: other tools leave no trailer).

| Month | Commits | AI co-authored | Share |
|---|---|---|---|
| 2025-10 to 2026-01 | ~580/month | 0 | 0% |
| 2026-02 | 630 | 19 | 3% |
| 2026-03 | 905 | 125 | 14% |
| 2026-04 | 767 | 471 | 61% |
| 2026-05 | 580 | 464 | 80% |
| 2026-06 | 1107 | 948 | 86% |
| 2026-07 | 722 | 460 | 64% |
| 2026-08 | 808 | 714 | 88% |
| 2026-09 | 617 | 518 | 84% |

## PR throughput x3 (`jarvis`)

- Oct 2025 - Jan 2026: 67 PRs, ~17/month
- Apr - Sep 2026: 343 PRs, ~57/month
- Team-level effect (I opened 34 PRs myself, mostly in April)

## ~1.7 FTE

Commits relative to the main full-time developer (Dev A, base 100%): me ~24%, Dev B ~10%, 4 other developers ~9% combined. Plus occasional contributions.

## 2 internal tools built almost entirely with AI (~80k lines)

| Tool | Stack | Size at HEAD | My commits (Feb-Sep) | AI co-authored |
|---|---|---|---|---|
| icecat-browser | Rust + Svelte | 135 files, ~32k lines | 202 | 193 (96%) |
| arc-editor | TypeScript | 249 files, ~51k lines | 146 | 101 (69%) |

Both used daily by the team. arc-editor later taken over by 4 other contributors.

## My own contribution (Feb-Sep, all repos)

~1 100 commits, ~72% AI co-authored. `jarvis` alone: 663 commits (468 AI co-authored), +204k / -58k lines.
