import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { GnaniVoice } from 'mastra-gnani';

for (const version of ['v2.5', 'v3.0']) {
  for (const transport of ['sse', 'websocket']) {
    const voice = new GnaniVoice({
      maxRetries: 0,
      speechModel: {
        name: `timbre-${version}`,
        language: 'en-IN',
        outputFormat: 'raw',
        audio_config: { sample_rate: 16000 },
      },
      listeningModel: { name: `prisma-${version}`, options: { language_code: 'en-IN' } },
    });
    const abortSignal = AbortSignal.timeout(45000);
    const chunks = [];
    for await (const part of await voice.speak('The weather is nice today.', {
      transport,
      abortSignal,
    }))
      chunks.push(part);
    const pcm = Buffer.concat(chunks);
    assert.ok(chunks.length > 1 && pcm.length > 3200 && pcm.length % 2 === 0);
    await wait(1200);
    const result = new Promise((resolve, reject) => {
      voice.on('writing', resolve);
      voice.on('error', ({ message }) => reject(new Error(message)));
    });
    try {
      await voice.connect({ sampleRate: 16000, abortSignal });
      await voice.send(pcm);
      await voice.commit();
      const { text } = await result;
      assert.match(text, /weather/i);
      console.log(version, transport, chunks.length, 'chunks, Prisma WebSocket:', text);
    } finally {
      voice.close();
    }
    await wait(1200);
  }
}
