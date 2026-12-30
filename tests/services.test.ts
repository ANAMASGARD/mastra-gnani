import { buffer } from 'node:stream/consumers';
import { expect, it, vi } from 'vitest';
import { type GnaniSpeakerEmbedding, GnaniVoice } from '../src/index.js';

const embedding: GnaniSpeakerEmbedding = {
  embedding: 'fixture',
  shape: [1, 768],
  dtype: 'torch.bfloat16',
};

it('uses Vachana for one utterance without sending the Timbre defaults', async () => {
  const bodies: Record<string, unknown>[] = [];
  const voice = new GnaniVoice({
    apiKey: 'test',
    speechModel: { name: 'timbre-v3.0', language: 'hi-IN', speed: 1.2, outputFormat: 'raw' },
    fetch: async (url, init) => {
      expect(new Headers(init?.headers).get('x-api-key-id')).toBe('test');
      if (String(url).endsWith('/voice-clone/embeddings')) {
        if (!(init?.body instanceof FormData)) throw new Error('Expected multipart audio');
        expect(init.body.get('audio_file')).toMatchObject({ name: 'reference.wav' });
        return Response.json({ data: { voice_clone_embedding: embedding } });
      }
      bodies.push(JSON.parse(String(init?.body)));
      return new Response(new Uint8Array([1, 2]));
    },
  });
  const speakerEmbedding = await voice.createEmbedding({
    file: Buffer.from([1]),
    filename: 'reference.wav',
  });
  expect(await buffer(await voice.speak('hello', { speakerEmbedding }))).toEqual(
    Buffer.from([1, 2]),
  );
  await buffer(await voice.speak('नमस्ते'));
  expect(bodies[0]).toEqual({
    model: 'vachana-vc-v1',
    text: 'hello',
    speaker_embedding: embedding,
    audio_config: expect.objectContaining({ container: 'raw' }),
  });
  expect(bodies[1]).toMatchObject({
    model: 'timbre-v3.0',
    voice: 'Shivani',
    language: 'hi-IN',
    speed: 1.2,
  });
  expect(bodies[1]).not.toHaveProperty('speaker_embedding');
  expect(JSON.stringify(voice.serializeForSpan())).not.toContain(embedding.embedding);
});

it('rejects conflicting cloned speech settings before a request', async () => {
  const fetch = vi.fn();
  const voice = new GnaniVoice({ apiKey: 'test', fetch });
  await expect(
    voice.speak('hi', { speakerEmbedding: embedding, speaker: 'Kaveri' }),
  ).rejects.toThrow(/Cloned speech/);
  expect(fetch).not.toHaveBeenCalled();
});

it('resumes batch results and keeps API headers off storage requests', async () => {
  const voice = new GnaniVoice({
    apiKey: 'test',
    fetch: async (url, init) => {
      if (String(url).startsWith('https://storage.example/')) {
        expect(new Headers(init?.headers).has('x-api-key-id')).toBe(false);
        return Response.json({ full_transcript: 'hello' });
      }
      expect(String(url)).toContain('/stt/v3/batch/jobs/example/files');
      expect(new Headers(init?.headers).get('x-api-key-id')).toBe('test');
      return Response.json({
        data: [
          {
            file_id: 'one',
            original_path: 'one.wav',
            status: 'COMPLETED',
            transcript_url: 'https://storage.example/one',
          },
          {
            file_id: 'two',
            original_path: 'two.wav',
            status: 'FAILED',
            error_message: 'No speech',
          },
        ],
        pagination: { has_more: false },
      });
    },
  });
  const result = await voice.batch.results('example');
  expect(result.text).toBe('hello');
  expect(result.failed).toEqual([expect.objectContaining({ name: 'two.wav', error: 'No speech' })]);
});
