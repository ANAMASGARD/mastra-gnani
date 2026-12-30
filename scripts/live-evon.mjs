import assert from 'node:assert/strict';
import { buffer } from 'node:stream/consumers';
import { setTimeout as wait } from 'node:timers/promises';
import { Agent } from '@mastra/core/agent';
import { createTool } from '@mastra/core/tools';
import { evon, GnaniVoice } from 'mastra-gnani';
import { z } from 'zod';

const settings = {
  providerOptions: { gnani: { enable_thinking: false } },
  modelSettings: { maxRetries: 0, maxOutputTokens: 1024 },
};
const model = evon({ timeoutMs: 45000 });
const agent = new Agent({
  id: 'voice',
  name: 'Voice assistant',
  instructions: 'Answer in English in a few words, without explanation.',
  voice: new GnaniVoice({ maxRetries: 0, timeoutMs: 30000 }),
  model,
});

const audio = await agent.voice.speak('What is the capital of India?', { language: 'en-IN' });
await wait(1200);
const question = await agent.voice.listen(audio);
assert.match(question, /india/i);
await wait(1200);
const answer = await agent.generate(question, settings);
assert.match(answer.text, /delhi|दिल्ली/i);
await wait(1200);
const speech = await buffer(await agent.voice.speak(answer.text));
assert.equal(speech.toString('ascii', 0, 4), 'RIFF');
assert.ok(speech.length > 1024);
console.log('Prisma → Evon → Timbre', question, answer.text, speech.length, 'WAV bytes');

await wait(1200);
const stream = await agent.stream('Which planet is called the red planet?', settings);
let text = '';
for await (const token of stream.textStream) text += token;
assert.match(text, /mars|मंगल/i);
console.log('Evon streamed text', text);

await wait(1200);
const result = await agent.generate('Extract the city from "I live in Mumbai".', {
  ...settings,
  structuredOutput: { schema: z.object({ city: z.string() }) },
});
assert.equal(result.object.city, 'Mumbai');
console.log('Evon structured output', result.object.city);

await wait(1200);
const calls = [];
const lookup = createTool({
  id: 'lookup',
  description: 'Look up a train platform by train number.',
  inputSchema: z.object({ train: z.number() }),
  execute: async ({ train }) => {
    calls.push(train);
    return { platform: 7 };
  },
});
const assistant = new Agent({
  id: 'trains',
  name: 'Trains',
  instructions: 'Use lookup for every train question.',
  model,
  tools: { lookup },
});
await assistant.generate('Which platform for train 123?', {
  ...settings,
  maxSteps: 1,
  toolChoice: { type: 'tool', toolName: 'lookup' },
});
assert.deepEqual(calls, [123]);
console.log('Evon called a Mastra tool with train 123');
