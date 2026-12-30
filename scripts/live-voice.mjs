import assert from 'node:assert/strict';
import { buffer } from 'node:stream/consumers';
import { setTimeout as wait } from 'node:timers/promises';
import { CompositeVoice } from '@mastra/core/voice';
import { GnaniVoice } from 'mastra-gnani';

for (const version of ['v2.5', 'v3.0']) {
  const provider = new GnaniVoice({
    maxRetries: 0,
    timeoutMs: 30000,
    listeningModel: { name: `prisma-${version}`, options: { language_code: 'en-IN' } },
    speechModel: {
      name: `timbre-${version}`,
      language: 'en-IN',
      audio_config: { sample_rate: 16000 },
    },
  });
  const voice = new CompositeVoice({ input: provider, output: provider });
  const audio = await buffer(await voice.speak('The capital of India is New Delhi.'));
  assert.equal(audio.toString('ascii', 0, 4), 'RIFF');
  assert.ok(audio.length > 10000 && audio.subarray(1024).some((byte) => byte !== 0));
  await wait(1200);
  const transcript = await voice.listen(audio);
  assert.match(transcript, /delhi/i);
  console.log(version, audio.length, 'WAV bytes,', transcript);
  await wait(1200);
}
