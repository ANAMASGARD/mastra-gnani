'use client';
import { useEffect, useRef, useState } from 'react';
import { respond, toWav } from '../lib/audio';
import { Icon } from './icons';
import { Tara } from './tara';

const states = {
  idle: 'Ready to talk',
  opening: 'Opening microphone',
  listening: 'Listening',
  reading: 'Transcribing',
  thinking: 'Thinking',
  preparing: 'Getting voice ready',
  speaking: 'Speaking',
};
type Status = keyof typeof states;
type Message = { id: string; role: 'assistant' | 'user'; content: string; audio?: AudioBuffer };
const models = [
  ['mic', 'Speech to text', 'Prisma v3.0', 'reading'],
  ['brain', 'Language model', 'Evon v3.5', 'thinking'],
  ['sound', 'Text to speech', 'Timbre v3.0', 'preparing'],
] as const;

export default function Home() {
  const [status, setStatus] = useState<Status>('idle');
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState(0);
  const log = useRef<HTMLDivElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const context = useRef<AudioContext | null>(null);
  const playback = useRef<AudioBufferSourceNode | null>(null);
  const current = useRef<AbortController | null>(null);
  const meter = useRef<HTMLDivElement>(null);

  useEffect(
    () => () => {
      current.current?.abort();
      recorder.current?.stream.getTracks().forEach((t) => {
        t.stop();
      });
      void context.current?.close();
    },
    [],
  );
  useEffect(() => {
    if (status !== 'listening') return;
    let elapsed = 0;
    const timer = setInterval(() => {
      setSeconds(++elapsed);
      if (elapsed === 25 && recorder.current?.state === 'recording') recorder.current.stop();
    }, 1000);
    return () => clearInterval(timer);
  }, [status]);
  const last = messages.at(-1)?.id;
  useEffect(() => {
    if (log.current && last) log.current.scrollTop = log.current.scrollHeight;
  }, [last]);

  function visualize(ctx: AudioContext, source: AudioNode, signal: AbortSignal) {
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    source.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);
    const frame = () => {
      if (signal.aborted || !meter.current) return;
      analyser.getByteFrequencyData(data);
      for (const [i, bar] of Array.from(meter.current.children).entries()) {
        const volume = data[Math.abs(15 - i)] / 255;
        (bar as HTMLElement).style.height = `${4 + volume * 36}px`;
      }
      requestAnimationFrame(frame);
    };
    frame();
    signal.addEventListener('abort', () => analyser.disconnect(), { once: true });
  }

  function play(ctx: AudioContext, audio: AudioBuffer) {
    const player = ctx.createBufferSource();
    player.buffer = audio;
    player.connect(ctx.destination);
    playback.current = player;
    const control = new AbortController();
    current.current = control;
    visualize(ctx, player, control.signal);
    player.onended = () => {
      control.abort();
      if (player === playback.current) {
        playback.current = null;
        setStatus('idle');
      }
    };
    player.start();
    setStatus('speaking');
  }

  async function submit(ctx: AudioContext, recording: Blob, signal: AbortSignal) {
    setStatus('reading');
    try {
      const wav = await toWav(ctx, recording);
      const history = messages.map(({ role, content }) => ({ role, content }));
      for await (const event of respond(wav, history, signal)) {
        if (signal.aborted) return;
        if (event.error) {
          setError(event.error);
          break;
        }
        const { question, answer, wav } = event;
        if (question) {
          setMessages((prev) => [
            ...prev,
            { id: crypto.randomUUID(), role: 'user', content: question },
          ]);
          setStatus('thinking');
        }
        if (answer) {
          setMessages((prev) => [
            ...prev,
            { id: crypto.randomUUID(), role: 'assistant', content: answer },
          ]);
          setStatus('preparing');
        }
        if (wav) {
          const audio = await ctx.decodeAudioData(
            Uint8Array.from(atob(wav), (c) => c.charCodeAt(0)).buffer,
          );
          if (signal.aborted) return;
          setMessages((prev) => prev.map((m, i) => (i === prev.length - 1 ? { ...m, audio } : m)));
          play(ctx, audio);
          return;
        }
      }
    } catch {
      if (!signal.aborted)
        setError('Could not finish this turn. Check your connection and server key.');
    }
    if (!signal.aborted) setStatus('idle');
  }

  async function start() {
    setError('');
    setStatus('opening');
    setSeconds(0);
    const control = new AbortController();
    current.current = control;
    let stream: MediaStream | undefined;
    try {
      const ctx = context.current ?? new AudioContext();
      context.current = ctx;
      await ctx.resume();
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mic = stream;
      if (control.signal.aborted) {
        mic.getTracks().forEach((t) => {
          t.stop();
        });
        return;
      }
      const recording = new MediaRecorder(mic);
      recorder.current = recording;
      const chunks: Blob[] = [];
      const visual = new AbortController();
      visualize(ctx, ctx.createMediaStreamSource(mic), visual.signal);
      recording.ondataavailable = (e) => chunks.push(e.data);
      recording.onstop = () => {
        visual.abort();
        mic.getTracks().forEach((t) => {
          t.stop();
        });
        recorder.current = null;
        if (!control.signal.aborted) void submit(ctx, new Blob(chunks), control.signal);
      };
      recording.start();
      setStatus('listening');
    } catch {
      stream?.getTracks().forEach((t) => {
        t.stop();
      });
      if (control.signal.aborted) return;
      setError('Allow microphone access on localhost or HTTPS, then try again.');
      setStatus('idle');
    }
  }

  function cancel() {
    current.current?.abort();
    if (recorder.current?.state === 'recording') recorder.current.stop();
    playback.current?.stop();
    playback.current = null;
    setError('');
    setStatus('idle');
  }

  const action =
    status === 'idle'
      ? 'Tap to talk'
      : status === 'listening'
        ? 'Send recording'
        : status === 'speaking'
          ? 'Stop speaking'
          : 'Cancel';
  return (
    <main data-state={status}>
      <header>
        <h1>
          <span className="brand">
            <Icon name="wave" />
          </span>
          Voice Lab
        </h1>
        <div className="by">
          Gnani AI <span>×</span> Mastra
        </div>
        <button
          type="button"
          className="reset"
          onClick={() => {
            cancel();
            setMessages([]);
          }}
        >
          <Icon name="reset" />
          New chat
        </button>
      </header>
      <div className="console">
        <section className="persona" aria-label="Tara, travel guide">
          <h2>Tara</h2>
          <span className="role">Travel guide</span>
          <Tara />
          <div key={status} ref={meter} className="meter" aria-hidden="true">
            {Array.from({ length: 31 }, (_, i) => (
              <i key={String(i - 15)} />
            ))}
          </div>
          <strong role="status">
            {states[status]}
            {status === 'listening' && ` · ${seconds}s`}
          </strong>
        </section>
        <section className="dialog" aria-label="Conversation">
          <h2>
            <Icon name="chat" />
            Conversation
          </h2>
          <div className="log" role="log" ref={log}>
            {messages.length === 0 && (
              <div className="welcome">
                <h3>Where to next?</h3>
                <p>Ask Tara a travel question in English or Hindi. Then try a follow-up.</p>
                <blockquote>“What should I see in Jaipur?”</blockquote>
              </div>
            )}
            {messages.map(({ id, role, content, audio }) => (
              <article className={role} key={id}>
                <b>{role === 'assistant' ? 'Tara' : 'You'}</b>
                <div>
                  <span lang={/[\u0900-\u097F]/.test(content) ? 'hi' : 'en'}>{content}</span>
                  {audio && (
                    <button
                      className="replay"
                      type="button"
                      aria-label="Replay answer"
                      disabled={status !== 'idle'}
                      onClick={() => {
                        const ctx = context.current;
                        if (ctx) {
                          void ctx.resume();
                          play(ctx, audio);
                        }
                      }}
                    >
                      <Icon name="sound" />
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button
            className="primary"
            type="button"
            onClick={() => {
              if (status === 'idle') void start();
              else if (status === 'listening') {
                if (recorder.current?.state === 'recording') recorder.current.stop();
              } else cancel();
            }}
          >
            <Icon name={status === 'idle' ? 'mic' : 'stop'} />
            {action}
          </button>
        </section>
      </div>
      <footer>
        {models.map(([icon, label, name, phase]) => (
          <div
            key={name}
            data-active={phase === status || (phase === 'preparing' && status === 'speaking')}
          >
            <Icon name={icon} />
            <span>{label}</span>
            <b>{name}</b>
          </div>
        ))}
      </footer>
    </main>
  );
}
