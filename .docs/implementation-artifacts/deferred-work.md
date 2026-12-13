# Deferred work

- source_spec: `.docs/implementation-artifacts/spec-1-1-run-the-app-with-one-command.md`
  summary: Automate the grading-path smoke check (compose up, then `:3000/api/health`, `/api/nope`, `/api/docs`).
  evidence: Verification Gap review: compose order, rewrite and startup sequence are only checked by hand; planned as Playwright against compose in Story 6.1.
- source_spec: `.docs/implementation-artifacts/spec-4-1-a-guard-that-only-keeps-what-the-sentence-says.md`
  summary: Decide the canonical food name when a confirmed AI draft keeps a definite or plural form ("bananen", "bananer") so the catalog does not split one food into two.
  evidence: Blind Hunter review: the guard keeps the provider's sentence-matched words and `normalize_name()` does not strip suffixes; Story 3.1's upsert keys on `normalize_name()` only.
