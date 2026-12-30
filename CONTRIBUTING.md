# Contributing

Maintainers work directly on `main`. Keep each change focused and sign off commits with
`git commit -s`. Follow the [repository workflow](AGENTS.md). If you do not have write
access, please open an issue with reproduction steps or a proposed change.

Use Node.js 22.13+ and the pnpm version in package.json. Run `pnpm install --frozen-lockfile`
and `pnpm check` to lint, typecheck, test and build. Use `pnpm exec biome check --write .`
to apply formatting. Keep normal tests offline. Live tests make billable requests.

Include a behavioral test, a runnable example for new public APIs and a short changelog entry.
Inspect `pnpm pack` when changing exports or dependencies. Report the runtime and package
manager versions tested.
