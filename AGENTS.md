# NGS: instructions for Claude and Codex

Pathology decision-support tool, published on GitHub Pages. Single-page HTML/JS, no build step. Logic and UI are in `index.html`. Test files are in `test/` (consultazione.test.js extract.js); there is no npm script, so check how to run them before changing logic.

## Rules
- Diagnostic content (entities, criteria, cutoffs, scoring, report wording) is curated by Filippo. Change it only on his instruction or from a cited source, never from memory. If code and source disagree, report it; do not choose.
- Before changing anything that can alter an output: plan first, state which outputs change, add or update tests (or, where none exist, say how you verified it) with at least one input per affected class, and run the tests before closing.
- After such a change, get an independent review against the agreed spec: `/verify-agent` in Claude Code, or a separate review pass against the cited source.
- Keep logic separate from the UI where the code allows it. No fake precision: show uncertainty and equivocal results.
- Offline-first: no external script, stylesheet or fetch URLs; libraries are kept locally with relative paths. On the Mac a local pre-commit hook enforces this; elsewhere check by hand. Never bypass hooks with `--no-verify`.
- No patient data in code, tests, fixtures, docs or commit messages.
- `AGENTS.md` is a copy of this file for Codex: keep the two aligned when you edit either.

## Regulatory status updates
- For each indication (gene/variant × histotype × drug × line), record three separate fields. Each field has its own verification date (DD/MM/YYYY) and a link to the source actually read:
  1. **EMA authorization**: EPAR / SmPC on ema.europa.eu; authorized indication text, including conditional, restricted or withdrawn status.
  2. **AIFA reimbursement**: AIFA determination published in the Gazzetta Ufficiale; reimbursement class (including Cnn); AIFA monitoring registry, if one exists; any listing under Law 648/96; reimbursed indication and any restriction.
  3. **Guidelines**: ESMO (with ESCAT tier) and AIOM; then NCCN (category).
- FDA goes only in a note (status and date). It never fills a missing EMA or AIFA field.
- When a datum is not found, write «non reperito al [DD/MM/YYYY]». Never «assente», «non approvato» or a blank field. A negative status (withdrawn, refused, not reimbursed) is written only when a source states it, with its link.
- The report fields (`referto`, `referto_diag`, `referto_pred`) are sentences to be copied into a pathology report: they contain no links, no verification dates, no «non reperito al» formulas and no regulatory or guideline status of any kind (EMA, AIFA, FDA, NCCN, ESMO, AIOM included). Regulatory status, guidelines and sources go only in `note` and `action`.
- Record each round in a dated file `verifica_fonti_YYYY-MM.md`, as already done. Changing the cards in `index.html` follows the Rules above. Do not change the card schema (the single `evidence` string) without Filippo's explicit instruction.

## Note for Codex
- `/verify-agent` exists only in Claude Code. For the independent review, do a separate review pass against the cited source and report the result and any open items.
