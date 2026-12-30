import { createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Agent } from '@mastra/core/agent';
import { evon, GnaniVoice } from 'mastra-gnani';

const agent = new Agent({
  id: 'gnani',
  name: 'Gnani assistant',
  instructions: 'Answer in the language of the question in one short sentence.',
  model: evon(),
  voice: new GnaniVoice(),
});

const [input, output] = process.argv.slice(2);
if (!input || !output)
  throw new Error('Usage: node examples/voice-agent.mjs question.wav answer.wav');
const question = await agent.voice.listen(createReadStream(input));
if (!question) throw new Error('No speech detected.');
const answer = await agent.generate(question);
const speech = await agent.voice.speak(answer.text);
await pipeline(speech, createWriteStream(output, { flags: 'wx' }));
