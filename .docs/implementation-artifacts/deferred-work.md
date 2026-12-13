# Deferred work

- source_spec: `.docs/implementation-artifacts/spec-1-1-run-the-app-with-one-command.md`
  summary: Automate the grading-path smoke check (compose up, then `:3000/api/health`, `/api/nope`, `/api/docs`).
  evidence: Verification Gap review: compose order, rewrite and startup sequence are only checked by hand; planned as Playwright against compose in Story 6.1.
