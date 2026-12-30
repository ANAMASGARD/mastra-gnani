import assert from 'node:assert/strict';
import { buffer } from 'node:stream/consumers';
import { setTimeout as wait } from 'node:timers/promises';
import { GnaniBatchError, GnaniVoice } from 'mastra-gnani';

const voice = new GnaniVoice({ maxRetries: 0, timeoutMs: 60000 });
const phrase =
  'The capital of India is New Delhi. The weather is pleasant today, and we are walking through the city together.';
const reference = await buffer(
  await voice.speak(phrase, {
    language: 'en-IN',
    audio_config: { sample_rate: 16000 },
  }),
);
assert.ok(reference.length > 160000 && reference.length < 960000);
const file = { name: 'synthetic.wav', data: reference };

await wait(1200);
const speakerEmbedding = await voice.createEmbedding({ file });
for (const transport of ['rest', 'sse', 'websocket']) {
  await wait(1200);
  const pcm = await buffer(
    await voice.speak('The weather is nice today.', {
      speakerEmbedding,
      transport,
      outputFormat: 'raw',
      audio_config: { sample_rate: 16000 },
    }),
  );
  assert.ok(pcm.length > 3200 && pcm.length % 2 === 0);
  let energy = 0;
  for (let i = 0; i < pcm.length; i += 2) energy += pcm.readInt16LE(i) ** 2;
  assert.ok(Math.sqrt((2 * energy) / pcm.length) > 10);
  console.log('Vachana', transport, pcm.length, 'non-silent PCM bytes');
}

for (const model of ['prisma-v2.5', 'prisma-v3.0']) {
  await wait(1200);
  try {
    const result = await voice.batch.transcribe({
      files: [file],
      config: { model, language_code: 'en-IN' },
      waitTimeoutMs: 180000,
    });
    assert.equal(result.failed.length, 0);
    assert.match(result.text, /delhi/i);
    console.log(model, 'batch', result.job.status, 'recognized Delhi');
  } catch (error) {
    if (!(error instanceof GnaniBatchError)) throw error;
    console.error(model, error.message, error.cause?.statusCode ?? '');
    process.exitCode = 1;
  }
}
