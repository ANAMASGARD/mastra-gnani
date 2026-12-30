import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { Agent } from '@mastra/core/agent';
import { CompositeVoice } from '@mastra/core/voice';
import { evon, GnaniVoice } from 'mastra-gnani';

const settings = {
  apiKey: 'offline',
  fetch: async (url: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(new Headers(init?.headers).get('x-api-key-id'), 'offline');
    const path = new URL(String(url)).pathname;
    if (path === '/stt/v3') return Response.json({ success: true, transcript: 'hello' });
    if (path === '/api/v1/tts/inference') return new Response(new Uint8Array([1, 2, 3, 4]));
    assert.equal(path, '/v1/chat/completions');
    return Response.json({
      id: 'example',
      object: 'chat.completion',
      created: 1,
      model: 'evon-v3.5',
      choices: [{ index: 0, message: { role: 'assistant', content: 'hi' }, finish_reason: 'stop' }],
    });
  },
};
const voice = new GnaniVoice({
  ...settings,
  speechModel: { name: 'timbre-v3.0', outputFormat: 'raw' },
});
const agent = new Agent({
  id: 'consumer',
  name: 'Consumer',
  instructions: 'Answer briefly.',
  model: evon(settings),
  voice: new CompositeVoice({ input: voice, output: voice }),
});
const input = await agent.voice.listen(Readable.from([new Uint8Array([1])]));
assert.equal(input, 'hello');
const result = await agent.generate(input);
assert.equal(result.text, 'hi');
const audio = await agent.voice.speak(Readable.from([result.text]));
assert.ok(audio);
assert.deepEqual([...(await buffer(audio))], [1, 2, 3, 4]);
console.log('Packed voice agent passed.');
