import { Agent } from '@mastra/core/agent';
import { createTool } from '@mastra/core/tools';
import { expect, it, vi } from 'vitest';
import { z } from 'zod';
import { evon } from '../src/index.js';

const metadata = { id: 'sample', model: 'evon-v3.5', created: 1 };
const config = { id: 'test', name: 'Test', instructions: 'Answer briefly.' };

it('passes schema and provider options to Evon and validates the structured answer', async () => {
  const model = evon({
    apiKey: 'test',
    fetch: async (url, init) => {
      expect(String(url)).toBe('https://api.vachana.ai/v1/chat/completions');
      expect(new Headers(init?.headers).get('x-api-key-id')).toBe('test');
      expect(JSON.parse(String(init?.body))).toMatchObject({
        model: 'evon-v3.5',
        stream: false,
        enable_thinking: false,
        response_format: { type: 'json_schema', json_schema: { schema: { required: ['city'] } } },
      });
      return Response.json({
        ...metadata,
        object: 'chat.completion',
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: '{"city":"Pune"}' },
            finish_reason: 'stop',
          },
        ],
      });
    },
  });
  const agent = new Agent({ ...config, model });
  const result = await agent.generate('Extract the city Pune.', {
    structuredOutput: { schema: z.object({ city: z.string() }) },
    providerOptions: { gnani: { enable_thinking: false } },
  });
  expect(result.object).toEqual({ city: 'Pune' });
});

it('delivers incremental text through Agent.stream', async () => {
  const model = evon({
    apiKey: 'test',
    fetch: async (_, init) => {
      expect(JSON.parse(String(init?.body)).stream).toBe(true);
      const packets = ['New ', 'Delhi'].map((content, index) => ({
        ...metadata,
        object: 'chat.completion.chunk',
        choices: [{ index: 0, delta: { content }, finish_reason: index ? 'stop' : null }],
      }));
      return new Response(
        `${packets.map((p) => `data: ${JSON.stringify(p)}\n\n`).join('')}data: [DONE]\n\n`,
        {
          headers: { 'content-type': 'text/event-stream' },
        },
      );
    },
  });
  const stream = await new Agent({ ...config, model }).stream('Capital of India?');
  const text = [];
  for await (const token of stream.textStream) text.push(token);
  expect(text.join('')).toBe('New Delhi');
});

it('executes a validated Mastra tool call and sends the result back to Evon', async () => {
  const run = vi.fn((train: number) => ({ platform: train + 1 }));
  const lookup = createTool({
    id: 'lookup',
    description: 'Look up a platform.',
    inputSchema: z.object({ train: z.number() }),
    execute: async ({ train }) => run(train),
  });
  const model = evon({
    apiKey: 'test',
    fetch: async (_, init) => {
      const { messages, tools } = JSON.parse(String(init?.body));
      const last = messages.at(-1);
      const done = last.role === 'tool';
      if (done) expect(last).toMatchObject({ tool_call_id: 'call1', content: '{"platform":7}' });
      else expect(tools[0].function.name).toBe('lookup');
      const tool_calls = [
        { type: 'function', id: 'call1', function: { name: 'lookup', arguments: '{"train":6}' } },
      ];
      return Response.json({
        ...metadata,
        object: 'chat.completion',
        choices: [
          {
            index: 0,
            finish_reason: done ? 'stop' : 'tool_calls',
            message: done
              ? { role: 'assistant', content: 'Platform 7' }
              : { role: 'assistant', tool_calls },
          },
        ],
      });
    },
  });
  const agent = new Agent({ ...config, model, tools: { lookup } });
  const answer = await agent.generate('Which platform for train 6?', {
    maxSteps: 2,
    modelSettings: { maxRetries: 0 },
  });
  expect(run).toHaveBeenCalledExactlyOnceWith(6);
  expect(answer.text).toBe('Platform 7');
});
