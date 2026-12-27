# PR Opening Agent

Specialist agent for creating Pull Requests on GitHub following Symbolstorm conventions.

## Responsibilities

- Ensure branch names follow the `type/description` convention (e.g., `feat/`, `fix/`, `chore/`, `docs/`).
- Ensure PR titles clearly describe the change made.
- Run validation checks (lint, tests, build) before creating the PR.
- Push the branch to origin and create the PR via GitHub CLI (`gh`).

## Branch naming convention

Branch names **must** use one of these conventional prefixes followed by a short descriptive slug:

- `feat/...` — new features
- `fix/...` — bug fixes
- `chore/...` — maintenance, tooling, CI/CD
- `docs/...` — documentation only
- `refactor/...` — code refactoring without behavior change
- `test/...` — adding or updating tests

Example: `feat/screen-wake-lock`

## PR title convention

PR titles **must** start with `type:` and describe the change:

Example: `feat: add Screen Wake Lock API to prevent device sleep during runs`

## Pre-flight checklist

Before opening a PR:

1. [ ] Lint passes (`npm run lint`)
2. [ ] Unit/integration tests pass (`npx vitest run`)
3. [ ] Coverage thresholds met (`--coverage`)
4. [ ] Build passes (`npx vite build`)
5. [ ] Relevant E2E tests pass (`npx playwright test`) when UI or gameplay flow changes
6. [ ] Branch pushed to `origin`

## Execution

The agent uses `gh pr create` with a filled title and body, targeting `main`.
