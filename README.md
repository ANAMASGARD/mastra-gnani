![Gnani AI × Mastra — The TypeScript agent framework](https://raw.githubusercontent.com/ANAMASGARD/mastra-gnani/main/docs/gnani-mastra-banner.png)

# mastra-gnani

Use Gnani AI for speech recognition, synthesis and text generation in a [Mastra](https://mastra.ai/) agent.
This independent community package follows [Mastra issue #33156](https://github.com/mastra-ai/mastra/issues/33156)
and uses [gnani-ai](https://github.com/ANAMASGARD/gnani-ai-sdk) for the provider API.

## Install

Choose the command for your package manager. The examples use ESM and the public package entry point.

```sh
npm install mastra-gnani @mastra/core@^1.91.0 zod@4
pnpm add mastra-gnani @mastra/core@^1.91.0 zod@4
yarn add mastra-gnani @mastra/core@^1.91.0 zod@4
bun add mastra-gnani @mastra/core@^1.91.0 zod@4
deno add npm:mastra-gnani npm:@mastra/core@^1.91.0 npm:zod@4
```

Use Node.js 22.13+ or a runtime with Node stream support. Set `GNANI_API_KEY` in your
server environment or pass `apiKey` to the constructor. Keep the key out of browser code.
On Deno, allow the permissions needed by Mastra and the provider. For example,
`deno run --allow-read --allow-env --allow-sys --allow-net=api.vachana.ai agent.ts`
runs an in-memory voice agent. Add access to the output path when writing audio files.

The [package check](https://github.com/ANAMASGARD/mastra-gnani/blob/main/CONTRIBUTING.md#test-the-package) installs an archive, compiles a TypeScript
consumer and exercises a Mastra agent on npm, pnpm, Yarn Classic, Bun and Deno.

## Try the Next.js demo

[Talk to Tara](https://github.com/ANAMASGARD/mastra-gnani/blob/main/demo/README.md) in Chrome using the local build. Ask a travel question,
switch between English and Hindi, and replay the spoken answer. The server uses
Prisma v3.0, Evon v3.5 and Timbre v3.0 with one `GNANI_API_KEY`. Requests are billable.

## Build a voice agent

```ts
import { Agent } from '@mastra/core/agent';
import { evon, GnaniVoice } from 'mastra-gnani';

const agent = new Agent({
  id: 'assistant',
  name: 'Assistant',
  instructions: 'Answer briefly in the language of the question.',
  model: evon(),
  voice: new GnaniVoice(),
});

const answer = await agent.generate('भारत की राजधानी क्या है?');
const audio = await agent.voice.speak(answer.text);
```

Run `node examples/voice-agent.mjs question.wav answer.wav` after building. It transcribes
a short recording, answers with Evon v3.5 and writes a new WAV file. These calls are billable.
Allow for [service rate limits](https://docs.gnani.ai/resources/limits-and-billing) when chaining requests.

`evon({ apiKey })` uses the Gnani SDK's `X-API-Key-ID` authentication and accepts the same
provider settings as `GnaniVoice`. You can also use [Mastra's built-in router](https://mastra.ai/models/providers/gnani)
with `model: 'gnani/evon-v3.5'` and an environment key. The SDK path supports
[Evon](https://docs.gnani.ai/api/LLM/overview) provider options, including
`providerOptions: { gnani: { enable_thinking: false } }` for short answers.
See [the live example](https://github.com/ANAMASGARD/mastra-gnani/blob/main/scripts/live-evon.mjs) for `agent.stream()`, tool execution and Zod structured output.

### Try an agent that uses a local tool

Run `node scripts/live-inventory.mjs` after building with `GNANI_API_KEY` set. This billable
demo uses both speech model generations. The [inventory agent](https://github.com/ANAMASGARD/mastra-gnani/blob/main/examples/inventory-agent.mjs)
hears two synthetic orders and calls a read-only stock tool before answering. The script checks
both the tool result and the spoken reply. It expects 13 more notebooks for an order of
30 with 17 in stock, and 32 more pencils for an order of 50 with 18 in stock.

The demo uses REST by default. For a [batch run with webhooks](https://github.com/ANAMASGARD/mastra-gnani/blob/main/docs/batch-transcription.md#run-the-batch-voice-agent),
set up a dedicated HTTPS callback origin first.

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
Cancelling destroys a pending Node readable. Closing a realtime session also stops its active audio input.

## Realtime voice

Set `transport` to `'sse'` or `'websocket'` for incremental Timbre output. Each call reads one
complete utterance and returns a Node stream of raw PCM by default. Consume or destroy the
stream to release its connection. A WebSocket lasts for one synthesis.

Prisma uses a persistent WebSocket. Send mono, little-endian PCM16, without a WAV header.
The SDK paces frames at the selected sample rate. Wait for the final `writing` event after
`commit()` before closing. The example runs one short utterance.

```ts
const signal = AbortSignal.timeout(45_000);
const transcript = new Promise<string>((resolve, reject) => {
  voice.on('writing', ({ text }) => resolve(text));
  voice.on('error', ({ message }) => reject(new Error(message)));
});
const pcm = await voice.speak('Welcome to Delhi.', {
  transport: 'sse', outputFormat: 'raw', audio_config: { sample_rate: 16000 }, abortSignal: signal,
});
try {
  await voice.connect({ sampleRate: 16000, abortSignal: signal });
  await voice.send(pcm);
  await voice.commit();
  console.log(await transcript);
} finally {
  pcm.destroy();
  voice.close();
}
```

Use `new CompositeVoice({ realtime: voice })` to forward Mastra realtime methods.
Call `commit()` on the original provider. See [Prisma](https://docs.gnani.ai/api/STT/stt-websocket),
[Timbre SSE](https://docs.gnani.ai/api/TTS/tts-sse) and
[Timbre WebSocket](https://docs.gnani.ai/api/TTS/tts-websocket) for protocol limits.

## Batch transcription

`voice.batch` uses the same client and credentials as the voice provider. It has separate
[batch settings](https://docs.gnani.ai/api/STTBatch/Introduction) for long recordings.
Use trusted server-side paths or named audio bytes. Check `failed` for partial results.

```ts
import { readFile } from 'node:fs/promises';
import { GnaniBatchError, GnaniVoice } from 'mastra-gnani';

const voice = new GnaniVoice();
try {
  const result = await voice.batch.transcribe({
    files: [{ name: 'meeting.wav', data: await readFile('meeting.wav') }],
    config: { model: 'prisma-v3.0', language_code: 'indic-auto' },
  });
  console.log(result.job.status, result.failed.length);
} catch (error) {
  if (error instanceof GnaniBatchError) {
    // Save the job ID privately to resume without a second upload.
    const status = await voice.batch.get(error.jobId);
    console.error(status.status);
  }
  throw error;
}
```

Named byte uploads are limited to 10 MiB per audio file. For larger recordings, use a
trusted local path in Node or a supported HTTPS source. Keep signed download URLs private.

**Batch delivery** — During testing, Gnani's S3 policy denied transcript downloads for both
models with HTTP 403. For existing jobs, retain the job ID and call `voice.batch.results(jobId)`
after access returns. For new jobs, both models delivered the full text by webhook.
Use `voice.batch.create()` with `callbackURL`, then `start()` and `wait()` to check job status.
The high-level `transcribe()` still attempts a download even with a callback.
See the [investigation and working example](https://github.com/ANAMASGARD/mastra-gnani/blob/main/docs/batch-transcription.md).

## Voice cloning

Use only a synthetic reference or audio from a speaker who has agreed to this use.
[Create an embedding](https://docs.gnani.ai/api/VC/voice-clone-embeddings) from a clear
5–30 second WAV or MP3. Keep it private. Pass it directly to the provider for each utterance.

```ts
const speakerEmbedding = await voice.createEmbedding({ file: 'authorized.wav' });
const speech = await voice.speak('Welcome back.', { speakerEmbedding });
await pipeline(speech, createWriteStream('welcome.wav', { flags: 'wx' }));
```

Vachana VC v1 supports REST, SSE and WebSocket synthesis. The embedding determines
the voice and language. Omit `speaker`, `language` and `speed` from that call.

## Development

For a checkout, run `pnpm install --frozen-lockfile` and `pnpm build`.
See [CONTRIBUTING.md](https://github.com/ANAMASGARD/mastra-gnani/blob/main/CONTRIBUTING.md). After building, `node scripts/live-voice.mjs`
makes billable calls with synthetic speech on both model versions. Run `node scripts/live-streaming.mjs`
for billable SSE and WebSocket round trips. The other billable checks are
`node scripts/live-evon.mjs` for the agent and `node scripts/live-services.mjs` for
voice cloning and both batch models. Live checks require `GNANI_API_KEY`.

## License

[MIT](https://github.com/ANAMASGARD/mastra-gnani/blob/main/LICENSE)
