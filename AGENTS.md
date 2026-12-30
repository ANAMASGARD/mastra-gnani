# Working on mastra-gnani

Read [README.md](README.md) and [CONTRIBUTING.md](CONTRIBUTING.md). Use pnpm and strict TypeScript.
Use public Mastra imports and delegate authentication, validation and transport to gnani-ai.
Keep the Node stream interface compatible with Agent and CompositeVoice. Test public behavior,
including cancellation and provider errors. Keep credentials, recordings and embeddings out of
Git, traces, logs and npm archives. Use synthetic speech for live tests.

Run `pnpm check` before submitting a change. Keep the README and Unreleased changelog in sync.
