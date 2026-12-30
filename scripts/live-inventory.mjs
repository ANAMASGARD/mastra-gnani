import assert from 'node:assert/strict';
import { buffer } from 'node:stream/consumers';
import { setTimeout as wait } from 'node:timers/promises';
import { GnaniVoice } from 'mastra-gnani';
import { createInventoryAgent } from '../examples/inventory-agent.mjs';
import { batchQuestion } from './batch-webhook.mjs';

const origin = process.env.GNANI_BATCH_WEBHOOK_ORIGIN;
const orders = [
  { version: 'v2.5', product: 'notebooks', quantity: 30, available: 17 },
  { version: 'v3.0', product: 'pencils', quantity: 50, available: 18 },
];

for (const { version, product, quantity, available } of orders) {
  const model = `prisma-${version}`;
  const voice = new GnaniVoice({
    maxRetries: 0,
    timeoutMs: 45000,
    listeningModel: { name: model, options: { language_code: 'en-IN', format: 'transcribe' } },
    speechModel: {
      name: `timbre-${version}`,
      language: 'en-IN',
      audio_config: { sample_rate: 16000 },
    },
  });
  const agent = createInventoryAgent(voice);
  const request = `We have an order for ${quantity} ${product}. How many more ${product} do we need to buy?`;
  const audio = await buffer(await agent.voice.speak(request));
  await wait(1200);
  const question = origin
    ? await batchQuestion(voice.batch, model, audio, origin)
    : await agent.voice.listen(audio);
  assert.ok(question.toLowerCase().includes(product));
  console.log(model, origin ? 'batch' : 'REST', question);

  await wait(1200);
  const answer = await agent.generate(question, {
    maxSteps: 3,
    modelSettings: { maxRetries: 0, temperature: 0, maxOutputTokens: 1024 },
    providerOptions: { gnani: { enable_thinking: false } },
  });
  const lookup = answer.toolResults.find(({ payload }) => payload.toolName === 'checkStock');
  assert.deepEqual(lookup?.payload.result, { product, available });
  const expected = new RegExp(`\\b${quantity - available}\\b`);
  assert.match(answer.text, expected);
  console.log('Stock', available, '→', answer.text);

  await wait(1200);
  const reply = await agent.voice.speak(answer.text);
  await wait(1200);
  const heard = await agent.voice.listen(reply);
  assert.match(heard, expected);
  assert.ok(heard.toLowerCase().includes(product));
  console.log('Verified spoken answer', heard);
  await wait(1200);
}
