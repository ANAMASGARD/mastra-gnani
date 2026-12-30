# Contributing

Use Node.js 22.13+ and the pnpm version in package.json. Run `pnpm install --frozen-lockfile`
and `pnpm check` to lint, typecheck, test and build. Use `pnpm exec biome check --write .`
to apply formatting. Keep normal tests offline and use explicit opt-in for billable requests.

Open one focused PR with a conventional title. Include a test for the behavior, an example for
new public APIs and a short changelog entry. Run `pnpm pack` and inspect the archive when
changing exports or dependencies. Report the runtime and package manager versions tested.
