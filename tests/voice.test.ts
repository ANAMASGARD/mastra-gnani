import { PassThrough, Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { Agent } from '@mastra/core/agent';
import { CompositeVoice } from '@mastra/core/voice';
import { afterEach, expect, it, vi } from 'vitest';
import { GnaniVoice, type SpeakOptions } from '../src/index.js';

afterEach(() => {
  vi.unstubAllEnvs();
});

it.each([
  ['prisma-v3.0', 'timbre-v3.0', 'Shivani', 34],
  ['prisma-v2.5', 'timbre-v2.5', 'Kaveri', 42],
] as const)('round trips %s with %s through CompositeVoice', async (stt, tts, speaker, count) => {
  const bytes = Buffer.from([1, 2, 3]);
  const voice = new GnaniVoice({
    apiKey: 'test-key',
    listeningModel: { name: stt, options: { language_code: 'hi-IN', format: 'verbatim' } },
    speechModel: { name: tts, language: 'en-IN', outputFormat: 'mp3' },
    fetch: async (url, init) => {
      expect(new Headers(init?.headers).get('x-api-key-id')).toBe('test-key');
      if (String(url).endsWith('/tts/inference')) {
        expect(JSON.parse(String(init?.body))).toMatchObject({
          model: tts,
          text: 'नमस्ते',
          voice: speaker,
          language: 'en-IN',
          audio_config: { container: 'mp3' },
        });
        return new Response(bytes, { headers: { 'Content-Type': 'audio/mpeg' } });
      }
      expect(String(url)).toMatch(/\/stt\/v3$/);
      const form = init?.body as FormData;
      expect(form.get('model')).toBe(stt);
      expect(form.get('language_code')).toBe('en-IN');
      expect(form.get('format')).toBe('verbatim');
      const file = form.get('audio_file') as File;
      expect(file.name).toBe('demo.mp3');
      expect(Buffer.from(await file.arrayBuffer())).toEqual(bytes);
      return Response.json({ success: true, transcript: 'Hello' });
    },
  });
  const composite = new CompositeVoice({ input: voice, output: voice });
  expect(await composite.getListener()).toEqual({ enabled: true });
  const speakers = await composite.getSpeakers();
  expect(speakers).toHaveLength(count);
  expect(speakers).toContainEqual({ voiceId: speaker });
  const phrase = Buffer.from('नमस्ते');
  const audio = await composite.speak(Readable.from([phrase.subarray(0, 2), phrase.subarray(2)]));
  if (!audio) throw new Error('Expected audio');
  expect(
    await composite.listen(audio, { filename: 'demo.mp3', options: { language_code: 'en-IN' } }),
  ).toBe('Hello');
  expect(JSON.stringify(voice.serializeForSpan())).not.toContain('test-key');
});

it('uses the environment key and per-call overrides through Agent.voice', async () => {
  vi.stubEnv('GNANI_API_KEY', 'env-test');
  const voice = new GnaniVoice({
    fetch: async (_, init) => {
      expect(new Headers(init?.headers).get('x-api-key-id')).toBe('env-test');
      expect(JSON.parse(String(init?.body))).toMatchObject({
        text: 'hello',
        voice: 'Avinash',
        language: 'hi-IN',
        speed: 1.2,
        audio_config: { container: 'raw', sample_rate: 16000 },
      });
      return new Response(new Uint8Array([1, 2]));
    },
  });
  const agent = new Agent({
    id: 'test',
    name: 'test',
    instructions: 'Test.',
    voice,
    model: 'gnani/evon-v3.5',
  });
  const options: SpeakOptions = {
    speaker: 'avinash',
    language: 'hi-IN',
    speed: 1.2,
    outputFormat: 'raw',
    audio_config: { sample_rate: 16000 },
  };
  const audio = await agent.voice.speak('hello', options);
  if (!audio) throw new Error('Expected audio');
  expect(await buffer(audio)).toEqual(Buffer.from([1, 2]));
});

it('rejects invalid input and cancellation before sending a request', async () => {
  const fetch = vi.fn();
  const voice = new GnaniVoice({ fetch, apiKey: 'unused' });
  await expect(voice.speak('hello', { speaker: 'Nalini' })).rejects.toThrow(/speaker/);
  await expect(voice.listen(new Uint8Array())).rejects.toThrow(/empty/);
  await expect(voice.listen(Buffer.from([1]), { filename: 'a.txt' })).rejects.toThrow(/extension/);
  await expect(voice.speak('hello', { abortSignal: AbortSignal.abort() })).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
});

it('propagates authentication and provider errors', async () => {
  vi.stubEnv('GNANI_API_KEY', undefined);
  await expect(new GnaniVoice().listen(Buffer.from([1]))).rejects.toThrow(/GNANI_API_KEY/);
  const voice = new GnaniVoice({
    apiKey: 'invalid',
    fetch: async () => Response.json({ message: 'Permission denied' }, { status: 403 }),
  });
  await expect(voice.speak('hello')).rejects.toThrow('Permission denied');
});

it.each(['listen', 'speak'] as const)('cancels %s while waiting for input', async (method) => {
  const fetch = vi.fn();
  const voice = new GnaniVoice({ apiKey: 'offline', fetch });
  const input = new PassThrough();
  const controller = new AbortController();
  const result = voice[method](input, { abortSignal: controller.signal });
  controller.abort();
  try {
    expect(input.destroyed).toBe(true);
    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    input.destroy();
    await Promise.allSettled([result]);
  }
});
