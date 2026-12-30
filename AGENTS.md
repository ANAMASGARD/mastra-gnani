# Working on mastra-gnani

## Use main only

- Work, commit and push directly on `main`. Do not create feature branches, worktrees for
  separate branches, pull requests or PR stacks.
- Start with `git status --short --branch`. Preserve unrelated edits. If the checkout is on
  another branch, switch to `main` only when doing so leaves local work intact.
- Fetch `origin/main` and use a fast-forward update. Stop and report divergent history or
  conflicting edits. Never force-push, reset someone else's changes or bypass branch protection.
- Make small, focused commits with conventional subjects and `git commit -s`. Use the configured
  Git identity. Push with `git push origin main` and check CI for that commit.
- Publishing on npm and tagging a release require a separate explicit request.

## Package boundaries

Read [README.md](README.md) for the public API and [CONTRIBUTING.md](CONTRIBUTING.md) for setup.
This is an independent TypeScript integration. Keep the package installable from npm with npm,
pnpm, Yarn, Bun and Deno. Use pnpm for repository work and commit only its lockfile.

- Export the supported API from `src/index.ts`. Use ESM with explicit `.js` import suffixes,
  strict types and public `@mastra/core` entry points. Do not import Mastra internals.
- Adapt Mastra voice methods in `src/voice.ts`. Keep `Agent.voice` and `CompositeVoice` working.
  Delegate protocol parsing, model validation, credentials, retries and frame pacing to `gnani-ai`.
- Test observable results through the public API. Cover both model generations when changing
  speech behavior. Verify errors, cancellation, early disconnects and resource cleanup for streams.
- Update the README, runnable examples and the Unreleased changelog for public changes.
  Match the existing style and avoid unrelated refactors.

## Verification and privacy

1. Install with `pnpm install --frozen-lockfile`. Run `pnpm check` for Biome, TypeScript,
   offline Vitest tests and the declaration build. Fix failures before pushing.
2. When changing the public API or dependencies, inspect `pnpm pack` and test the archive
   in isolated consumers. Check both runtime behavior and TypeScript imports.
3. Run billable live scripts only with authorization. Use synthetic speech or recordings
   explicitly approved for the intended use. Keep keys server-side and use process-scoped
   environment variables. Never commit or log credentials, signed URLs, recordings or embeddings.
4. Report the checks run, failures and unverified cases. Distinguish local package tests from
   public registry installs.
