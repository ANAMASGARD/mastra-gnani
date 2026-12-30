# mastra-gnani

Use Gnani AI for speech recognition and synthesis in a [Mastra](https://mastra.ai/) agent.
This independent community package follows [Mastra issue #33156](https://github.com/mastra-ai/mastra/issues/33156)
and uses [gnani-ai](https://github.com/ANAMASGARD/gnani-ai-sdk) for the provider API.

## Install

Use one command after the first npm release. For a checkout, run `pnpm install --frozen-lockfile`
and `pnpm build`. The examples use ESM and the public package entry point.

```sh
npm install mastra-gnani @mastra/core@^1.91.0 zod@4
pnpm add mastra-gnani @mastra/core@^1.91.0 zod@4
yarn add mastra-gnani @mastra/core@^1.91.0 zod@4
bun add mastra-gnani @mastra/core@^1.91.0 zod@4
deno add npm:mastra-gnani npm:@mastra/core@^1.91.0 npm:zod@4
```

Use Node.js 22.13+ or a runtime with Node stream support. Set `GNANI_API_KEY` in your
server environment or pass `apiKey` to the constructor. Keep the key out of browser code.

## Listen and speak

```ts
import { createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { GnaniVoice } from 'mastra-gnani';

const voice = new GnaniVoice({
  listeningModel: { name: 'prisma-v3.0', options: { language_code: 'indic-auto' } },
  speechModel: { name: 'timbre-v3.0', language: 'auto' },
  speaker: 'Shivani',
});

const words = await voice.listen(createReadStream('question.wav'));
await pipeline(await voice.speak(words), createWriteStream('echo.wav'));
```

Pass `voice` to an Agent, or combine providers with `new CompositeVoice({ input: voice, output: voice })`
from `@mastra/core/voice`. Use the provider directly for typed Gnani-specific options.

| Method | Behavior |
| --- | --- |
| `listen(streamOrBytes, { filename, options })` | Buffers one clip up to 30 seconds. Defaults to WAV. Pass a file name for MP3, OGG, FLAC, AAC or M4A. Returns the transcript. |
| `speak(textOrStream, { speaker, language, speed, outputFormat, audio_config })` | Reads one utterance of up to 2,048 characters and returns a Node readable of audio bytes. WAV is the REST default. |
| `getSpeakers()` | Lists the selected Timbre model's voice IDs offline. |
| `getListener()` | Reports support for transcription. No network or key check is performed. |

Prisma v3.0 defaults to automatic language detection and accepts hints such as
`options: { keyterms: ['Mastra'], format: 'codemix' }`. For v2.5 set
`listeningModel: { name: 'prisma-v2.5', options: { language_code: 'en-IN' } }`.
Timbre v3.0 defaults to Shivani. Use `speechModel: { name: 'timbre-v2.5' }` for Kaveri.
Each model has its own [speaker list and options](https://docs.gnani.ai/api/introduction/capability-matrix).
Per-call settings override constructor defaults. Both methods accept `abortSignal`.

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md). After building, `node scripts/live-voice.mjs`
makes billable calls with synthetic speech on both model versions.

## License

[MIT](LICENSE)
