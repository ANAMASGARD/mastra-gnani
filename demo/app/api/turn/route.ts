import { buffer } from 'node:stream/consumers';
import { z } from 'zod';
import { createGuide } from '../../../lib/agent';

const historySchema = z
  .array(
    z.object({
      role: z.enum(['user', 'assistant']),
      content: z.string().trim().min(1).max(2048),
    }),
  )
  .max(12);

export async function POST(request: Request) {
  if (
    request.headers.get('origin') !==
    `${new URL(request.url).protocol}//${request.headers.get('host')}`
  ) {
    return new Response(null, { status: 403 });
  }
  if (!process.env.GNANI_API_KEY)
    return new Response('Set GNANI_API_KEY on the server.', { status: 503 });
  const size = Number(request.headers.get('content-length'));
  if (!size || size > 1_000_000)
    return new Response('Please send a shorter recording.', { status: 413 });

  const form = await request.formData().catch(() => null);
  const audio = form?.get('audio');
  const history = historySchema.safeParse(
    form?.getAll('message').map((item) => {
      try {
        return JSON.parse(String(item));
      } catch {
        return null;
      }
    }),
  );
  if (!(audio instanceof File) || audio.type !== 'audio/wav' || !history.success) {
    return new Response('Invalid voice request.', { status: 400 });
  }
  const bytes = new Uint8Array(await audio.arrayBuffer());
  const signal = request.signal;
  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) =>
        controller.enqueue(new TextEncoder().encode(`${JSON.stringify(data)}\n`));
      let stage = 'transcribe your question';
      try {
        const { agent, voice } = createGuide();
        const question = await agent.voice.listen(bytes, { abortSignal: signal });
        if (typeof question !== 'string' || !question.trim()) {
          send({ error: 'No speech detected. Try again closer to the microphone.' });
          return;
        }
        send({ question });
        stage = 'generate an answer';
        const result = await agent.generate(
          [...history.data, { role: 'user', content: question }],
          {
            abortSignal: signal,
            modelSettings: { maxRetries: 0, temperature: 0.2, maxOutputTokens: 1024 },
            providerOptions: { gnani: { enable_thinking: false } },
          },
        );
        const answer = result.text.trim();
        if (!answer) throw new Error('Empty answer');
        send({ answer });
        stage = 'read the answer aloud';
        const speech = await voice.speak(answer, { abortSignal: signal });
        if (!speech) throw new Error('Empty speech');
        send({ wav: (await buffer(speech)).toString('base64') });
      } catch {
        if (!signal.aborted) send({ error: `Could not ${stage}. Please try again.` });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' },
  });
}
