// Decode the browser's native recording and downmix to a 16 kHz mono PCM WAV for Prisma.
export async function toWav(context: AudioContext, recording: Blob) {
  const input = await context.decodeAudioData(await recording.arrayBuffer());
  const rate = 16000;
  const offline = new OfflineAudioContext(1, Math.ceil(input.duration * rate), rate);
  const source = offline.createBufferSource();
  source.buffer = input;
  source.connect(offline.destination);
  source.start();
  const samples = (await offline.startRendering()).getChannelData(0);
  const data = new DataView(new ArrayBuffer(44 + samples.length * 2));
  function tag(offset: number, value: string) {
    for (let i = 0; i < value.length; i++) data.setUint8(offset + i, value.charCodeAt(i));
  }
  tag(0, 'RIFF');
  data.setUint32(4, data.byteLength - 8, true);
  tag(8, 'WAVEfmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  tag(36, 'data');
  data.setUint32(40, samples.length * 2, true);
  for (const [i, sample] of samples.entries()) {
    data.setInt16(44 + 2 * i, Math.max(-1, Math.min(1, sample)) * 32767, true);
  }
  return new Blob([data.buffer], { type: 'audio/wav' });
}

export async function* respond(
  audio: Blob,
  messages: { role: string; content: string }[],
  signal: AbortSignal,
) {
  const body = new FormData();
  body.append('audio', audio, 'question.wav');
  for (const message of messages.slice(-12)) body.append('message', JSON.stringify(message));
  const response = await fetch('/api/turn', { method: 'POST', body, signal });
  if (response.status === 503) {
    yield { error: 'Set GNANI_API_KEY on the Next.js server and restart the app.' };
    return;
  }
  if (!response.ok || !response.body) throw new Error('Request failed');
  let pending = '';
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const lines = (pending + value).split('\n');
    pending = lines.pop() ?? '';
    for (const line of lines)
      yield JSON.parse(line) as {
        question?: string;
        answer?: string;
        wav?: string;
        error?: string;
      };
  }
}
