import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { setTimeout as wait } from 'node:timers/promises';

// This single-job demo needs an HTTPS origin forwarding to 127.0.0.1:8787.
// Only the synthetic question is submitted. Never log the callback body or URL.
export async function batchQuestion(batch, model, audio, origin) {
  const url = new URL(`/batch/${randomUUID()}`, origin);
  if (url.protocol !== 'https:') throw new Error('The webhook origin must use HTTPS.');
  let jobId;
  const transcript = Promise.withResolvers();
  const receiver = createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== url.pathname || !jobId) {
      return res.writeHead(404).end();
    }
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 512 * 1024) return res.writeHead(413).end();
        chunks.push(chunk);
      }
      const event = JSON.parse(Buffer.concat(chunks).toString());
      const file = event.transcripts?.[0];
      if (
        event.event !== 'job.completed' ||
        event.job_id !== jobId ||
        file?.job_id !== jobId ||
        file.model !== model ||
        !file.full_transcript?.trim()
      ) {
        return res.writeHead(400).end();
      }
      transcript.resolve(file.full_transcript);
      res.writeHead(200).end();
    } catch {
      res.writeHead(400).end();
    }
  });

  receiver.listen(8787, '127.0.0.1');
  await once(receiver, 'listening');
  try {
    const job = await batch.create({
      files: [new File([audio], 'question.wav', { type: 'audio/wav' })],
      config: { model, language_code: 'en-IN' },
      callbackURL: url.href,
    });
    jobId = job.job_id;
    await wait(1200);
    const initialState = await batch.start(jobId);
    const terminal = await batch.wait(jobId, { initialState, waitTimeoutMs: 180000 });
    if (terminal.status !== 'COMPLETED') throw new Error(`Batch ended with ${terminal.status}`);
    return await Promise.race([
      transcript.promise,
      wait(30000, null, { ref: false }).then(() => {
        throw new Error('No matching webhook received for the completed job.');
      }),
    ]);
  } finally {
    receiver.close();
    receiver.closeAllConnections();
  }
}
