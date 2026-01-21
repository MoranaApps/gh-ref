Copilot instructions for gh-ref

Purpose
This repo is a VS Code extension (TypeScript) that opens GitHub references from text.

Context
- Extension entrypoint: `src/extension.ts`.
- Tests live under `src/test/` and are run via `@vscode/test-cli` (`npm test`).
- Keep behavior stable: command id `githubRef.open` and its user-visible UX should not change unless explicitly requested.

Coding guidelines
- Keep changes small and focused.
- Prefer clear, explicit TypeScript over cleverness.
- Avoid changing user-facing text (command title, notifications, errors) unless the change is intentional.
- Do not add network calls (GitHub API) unless explicitly required; this extension should remain fast and offline-friendly.

TypeScript and style
- Target the repo’s `tsconfig.json` settings; keep types strict where possible.
- Use ESLint (repo config in `eslint.config.mjs`); do not bypass lint rules unless necessary.
- Avoid side effects on activation; register commands lazily and keep activation lightweight.

Testing
- Use the existing test harness (`npm test`).
- Add/adjust tests in `src/test/` when behavior changes.
- Tests should be deterministic and not depend on external services.

Pre-commit Quality Gates
Before opening a PR (or claiming work is done), run:
- `npm test` (runs `compile` + `lint` first via `pretest`)
- `npm run compile`
- `npm run lint`

Common commands
- Install dependencies: `npm ci`
- Build: `npm run compile`
- Lint: `npm run lint`
- Test: `npm test`
