import { once } from 'node:events';
import { PassThrough, Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { CompositeVoice } from '@mastra/core/voice';
import { expect, it, onTestFinished, vi } from 'vitest';
import { WebSocketServer } from 'ws';
import { GnaniVoice } from '../src/index.js';

async function fixture() {
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing port');
  const voice = new GnaniVoice({ apiKey: 'offline', baseURL: `http://127.0.0.1:${address.port}` });
  onTestFinished(async () => {
    voice.close();
    for (const client of server.clients) client.terminate();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  return { server, voice };
}

it('sends the selected PCM view and emits only final transcripts through CompositeVoice', async () => {
  const { server, voice } = await fixture();
  const realtime = new CompositeVoice({ realtime: voice });
  const audio: Buffer[] = [];
  const commands: string[] = [];
  server.on('connection', (ws, request) => {
    expect(request.url).toBe('/stt/v3/stream');
    expect(request.headers['x-api-key-id']).toBe('offline');
    expect(request.headers.model).toBe('prisma-v3.0');
    expect(request.headers.language_code).toBe('hi-IN');
    ws.send(JSON.stringify({ type: 'connected', config: {} }));
    ws.on('message', (data, binary) => {
      if (binary) audio.push(Buffer.from(data as Buffer));
      else {
        commands.push(JSON.parse(data.toString()).type);
        ws.send(JSON.stringify({ type: 'transcript', text: 'partial', is_final: false }));
        ws.send(JSON.stringify({ type: 'transcript', text: 'नमस्ते', is_final: true }));
      }
    });
  });
  const removed = vi.fn();
  realtime.on('writing', removed);
  realtime.off('writing', removed);
  const final = new Promise((resolve) => realtime.on('writing', resolve));
  await realtime.connect({ options: { language_code: 'hi-IN' } });
  await expect(voice.connect()).rejects.toThrow('already');
  await realtime.send(new Int16Array([0, 1, 2, 0]).subarray(1, 3));
  await realtime.send(Readable.from([Buffer.from([3, 0])]));
  await voice.commit();
  expect(await final).toEqual({ role: 'user', text: 'नमस्ते' });
  expect(removed).not.toHaveBeenCalled();
  expect(commands).toEqual(['commit']);
  expect(audio[0].subarray(0, 8)).toEqual(Buffer.from([1, 0, 2, 0, 3, 0, 0, 0]));
  realtime.close();
  await expect(voice.send(new Int16Array(1))).rejects.toThrow('Connect');
});

it('reports remote errors, closes the failed session and can reconnect', async () => {
  const { server, voice } = await fixture();
  server.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'connected', config: {} }));
    ws.once('message', () => ws.send(JSON.stringify({ type: 'error', message: 'Bad PCM' })));
  });
  const error = new Promise((resolve) => voice.on('error', resolve));
  await voice.connect();
  await voice.commit();
  expect(await error).toEqual({ message: 'Bad PCM' });
  await expect(voice.commit()).rejects.toThrow('Connect');
  await voice.connect();
  voice.close();
  voice.close();
});

it('cancels a pending connection', async () => {
  const { server, voice } = await fixture();
  const connected = once(server, 'connection');
  const opening = voice.connect();
  await connected;
  voice.close();
  await expect(opening).rejects.toThrow();
});

it('streams SSE audio across fragmented events and rejects premature EOF', async () => {
  const enc = new TextEncoder();
  const chunks = [
    'event: audio\ndata: {"au',
    'dio":"AQI="}\n\n',
    'event: complete\ndata: {"audio":"AwQ="}\n\n',
  ];
  const voice = new GnaniVoice({
    apiKey: 'offline',
    fetch: async (url) => {
      expect(String(url)).toMatch(/\/tts\/sse$/);
      return new Response(
        new ReadableStream({
          start(controller) {
            for (const part of chunks) controller.enqueue(enc.encode(part));
            controller.close();
          },
        }),
        { headers: { 'content-type': 'text/event-stream' } },
      );
    },
  });
  expect(await buffer(await voice.speak('hello', { transport: 'sse' }))).toEqual(
    Buffer.from([1, 2, 3, 4]),
  );
  chunks.pop();
  await expect(buffer(await voice.speak('hello', { transport: 'sse' }))).rejects.toThrow(
    'disconnected',
  );
});

it.each(['finish', 'cancel'])('closes the speech socket on %s', async (mode) => {
  const { server, voice } = await fixture();
  const closed = new Promise<void>((resolve) =>
    server.on('connection', (ws, req) => {
      expect(req.url).toBe('/api/v1/tts');
      ws.once('close', () => resolve());
      ws.on('message', (data) => {
        expect(JSON.parse(data.toString())).toMatchObject({
          text: 'hello',
          voice: 'Shivani',
          model: 'timbre-v3.0',
        });
        ws.send(JSON.stringify({ type: 'audio', data: { audio: 'AQI=' } }));
        if (mode === 'finish')
          ws.send(JSON.stringify({ type: 'complete', data: { audio: 'AwQ=' } }));
      });
    }),
  );
  const audio = await voice.speak('hello', { transport: 'websocket' });
  if (mode === 'finish') expect(await buffer(audio)).toEqual(Buffer.from([1, 2, 3, 4]));
  else {
    await once(audio, 'readable');
    audio.destroy();
  }
  await closed;
});

it('releases a pending PCM stream when the session closes', async () => {
  const { server, voice } = await fixture();
  server.on('connection', (socket) =>
    socket.send(JSON.stringify({ type: 'connected', config: {} })),
  );
  await voice.connect();
  const input = new PassThrough();
  const sending = voice.send(input);
  voice.close();
  try {
    expect(input.destroyed).toBe(true);
    await expect(sending).rejects.toMatchObject({ name: 'AbortError' });
  } finally {
    input.destroy();
    await Promise.allSettled([sending]);
  }
});
