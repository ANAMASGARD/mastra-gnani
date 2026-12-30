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

## Test the package

Run these commands from the repository root. The script installs the same archive in a
temporary project for each manager, compiles a strict TypeScript consumer and runs an offline
speech → agent → speech test. Deno uses an npm link to the unpacked archive before publication.

```sh
archive_dir=$(mktemp -d)
pnpm pack --pack-destination "$archive_dir"
for manager in npm pnpm yarn bun deno; do
  bash scripts/check-package.sh "$manager" "$archive_dir"/*.tgz || exit 1
done
```

CI checks the Node.js 22, 24 and 26 lines and all five package managers. Live checks are
separate. See the [README](README.md#development) for their scope.
