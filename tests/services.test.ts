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

it.concurrent.each(['recovered', 'denied', 'unchanged'])(
  'refreshes a denied transcript link without resubmitting the job (%s)',
  async (outcome) => {
    const downloads: string[] = [];
    let listings = 0;
    const voice = new GnaniVoice({
      apiKey: 'offline',
      fetch: async (url, init) => {
        expect(init?.method ?? 'GET').toBe('GET');
        const headers = new Headers(init?.headers);
        const target = new URL(String(url));
        if (target.hostname === 'api.vachana.ai') {
          expect(target.pathname).toBe('/stt/v3/batch/jobs/demo/files');
          expect(headers.get('x-api-key-id')).toBe('offline');
          listings++;
          return Response.json({
            data: [
              {
                file_id: 'clip',
                original_path: 'question.wav',
                status: 'COMPLETED',
                transcript_url: `https://storage.example/clip?revision=${outcome === 'unchanged' ? 1 : listings}`,
              },
            ],
            pagination: { has_more: false },
          });
        }
        expect(headers.has('x-api-key-id')).toBe(false);
        expect(init?.credentials).toBe('omit');
        downloads.push(target.search);
        if (downloads.length === 1 || outcome !== 'recovered')
          return new Response(null, { status: 403 });
        return Response.json({ full_transcript: 'We need 30 notebooks.' });
      },
    });
    const result = voice.batch.results('demo');
    if (outcome !== 'recovered') {
      await expect(result).rejects.toMatchObject({
        name: 'GnaniBatchError',
        jobId: 'demo',
        cause: { statusCode: 403, url: 'https://storage.example' },
      });
    } else {
      await expect(result).resolves.toMatchObject({ text: 'We need 30 notebooks.', failed: [] });
    }
    expect(listings).toBe(2);
    expect(downloads).toEqual(
      outcome === 'unchanged' ? ['?revision=1'] : ['?revision=1', '?revision=2'],
    );
  },
);

it.each(['prisma-v2.5', 'prisma-v3.0'] as const)(
  'registers callback delivery when creating a %s batch',
  async (model) => {
    const callbackURL = 'https://callbacks.example/receive';
    const config = { model, language_code: 'en-IN' };
    const voice = new GnaniVoice({
      apiKey: 'offline',
      fetch: async (url, init) => {
        expect(new URL(String(url)).pathname).toBe('/stt/v3/batch/jobs');
        expect(init?.method).toBe('POST');
        const form = await new Response(init?.body).formData();
        expect(form.get('callback_url')).toBe(callbackURL);
        expect(JSON.parse(String(form.get('config')))).toEqual(config);
        expect(form.get('files')).toMatchObject({ name: 'question.wav' });
        return Response.json({ job_id: 'queued', status: 'CREATED' });
      },
    });
    const job = await voice.batch.create({
      files: [new File(['synthetic'], 'question.wav', { type: 'audio/wav' })],
      config,
      callbackURL,
    });
    expect(job.job_id).toBe('queued');
  },
);
