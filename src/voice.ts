import { EventEmitter } from 'node:events';
import { addAbortSignal, Readable } from 'node:stream';
import { buffer, text } from 'node:stream/consumers';
import { MastraVoice, type VoiceEventMap } from '@mastra/core/voice';
import {
  createGnani,
  type GnaniProvider,
  type GnaniProviderSettings,
  type GnaniRealtimeTranscriptionOptions,
  type GnaniSpeakerEmbedding,
  type GnaniSpeechInput,
  type GnaniTimbreModelId,
  type GnaniTranscriptionModelId,
  type GnaniTranscriptionOptions,
  type GnaniVoiceCloneOptions,
} from 'gnani-ai';

type SpeechSettings = Pick<
  GnaniSpeechInput,
  'language' | 'speed' | 'outputFormat' | 'audio_config'
>;

export interface GnaniVoiceConfig extends GnaniProviderSettings {
  listeningModel?: { name: GnaniTranscriptionModelId; options?: GnaniTranscriptionOptions };
  speechModel?: { name: GnaniTimbreModelId } & SpeechSettings;
  speaker?: string;
}

export interface ListenOptions {
  filename?: string;
  options?: GnaniTranscriptionOptions;
  abortSignal?: AbortSignal;
}

export type ConnectOptions = Pick<
  GnaniRealtimeTranscriptionOptions,
  'sampleRate' | 'tuning' | 'options' | 'abortSignal'
>;
type Session = Awaited<ReturnType<GnaniProvider['stt']['realtime']['connect']>>;

export interface SpeakOptions extends SpeechSettings {
  speakerEmbedding?: GnaniSpeakerEmbedding;
  transport?: 'rest' | 'sse' | 'websocket';
  speaker?: string;
  abortSignal?: AbortSignal;
}

export class GnaniVoice extends MastraVoice<unknown, SpeakOptions, ListenOptions> {
  readonly #client;
  readonly #listening;
  readonly #speech;
  readonly #events = new EventEmitter();
  #lifetime?: AbortController;
  #session?: Session;

  constructor({
    listeningModel = { name: 'prisma-v3.0' },
    speechModel = { name: 'timbre-v3.0' },
    speaker = speechModel.name === 'timbre-v3.0' ? 'Shivani' : 'Kaveri',
    ...settings
  }: GnaniVoiceConfig = {}) {
    super({ name: 'Gnani', listeningModel, speechModel, speaker });
    this.#client = createGnani(settings);
    this.#listening = listeningModel;
    this.#speech = speechModel;
  }

  /** Submit and resume long recordings with the same authenticated client. */
  get batch(): GnaniProvider['stt']['batch'] {
    return this.#client.stt.batch;
  }

  /** Only use reference audio authorized for cloning. Keep the result private. */
  createEmbedding(input: GnaniVoiceCloneOptions): Promise<GnaniSpeakerEmbedding> {
    return this.#client.tts.createEmbedding(input);
  }

  override async getListener() {
    return { enabled: true };
  }

  override async getSpeakers() {
    return this.#client.tts.supportedVoices(this.#speech.name).map((voiceId) => ({ voiceId }));
  }

  override async listen(
    input: NodeJS.ReadableStream | Uint8Array,
    { filename, options, abortSignal }: ListenOptions = {},
  ): Promise<string> {
    abortSignal?.throwIfAborted();
    if (abortSignal && input instanceof Readable) addAbortSignal(abortSignal, input);
    const result = await this.#client.stt.transcribe({
      model: this.#listening.name,
      file: input instanceof Uint8Array ? input : await buffer(input),
      filename,
      options: { ...this.#listening.options, ...options },
      abortSignal,
    });
    return result.transcript;
  }

  override async speak(
    input: string | NodeJS.ReadableStream,
    options: SpeakOptions = {},
  ): Promise<Readable> {
    const { speakerEmbedding, abortSignal } = options;
    abortSignal?.throwIfAborted();
    if (abortSignal && input instanceof Readable) addAbortSignal(abortSignal, input);
    const { name, language, speed, outputFormat, audio_config } = this.#speech;
    const request: GnaniSpeechInput = {
      model: speakerEmbedding ? 'vachana-vc-v1' : name,
      text: typeof input === 'string' ? input : await text(input),
      outputFormat: options.outputFormat ?? outputFormat,
      audio_config: options.audio_config ?? audio_config,
      abortSignal,
    };
    if (speakerEmbedding) {
      if (options.speaker != null || options.language != null || options.speed != null) {
        throw new Error('Cloned speech does not accept speaker, language or speed.');
      }
      request.speaker_embedding = speakerEmbedding;
    } else {
      const speaker = options.speaker ?? this.speaker;
      const voice = this.#client.tts
        .supportedVoices(name)
        .find((id) => id.toLowerCase() === speaker?.toLowerCase());
      if (!voice) throw new RangeError(`Unknown speaker for ${name}. See getSpeakers().`);
      request.voice = voice;
      request.language = options.language ?? language;
      request.speed = options.speed ?? speed;
    }
    if (options.transport === 'sse') {
      return Readable.fromWeb(await this.#client.tts.stream(request));
    }
    if (options.transport === 'websocket') {
      const socket = await this.#client.tts.realtime.connect({ abortSignal });
      try {
        const stream = Readable.fromWeb(await socket.synthesize(request));
        return stream.once('close', socket.close);
      } catch (error) {
        socket.close();
        throw error;
      }
    }
    const audio = await this.#client.tts.synthesize(request);
    return Readable.from([Buffer.from(audio)], { objectMode: false });
  }

  override on<E extends string>(
    event: E,
    callback: (data: E extends keyof VoiceEventMap ? VoiceEventMap[E] : unknown) => void,
  ) {
    this.#events.on(event, callback);
  }

  override off<E extends string>(
    event: E,
    callback: (data: E extends keyof VoiceEventMap ? VoiceEventMap[E] : unknown) => void,
  ) {
    this.#events.off(event, callback);
  }

  override async connect({ abortSignal, sampleRate, tuning, options }: ConnectOptions = {}) {
    if (this.#lifetime) throw new Error('Prisma is already connecting or connected.');
    const lifetime = new AbortController();
    this.#lifetime = lifetime;
    const signal = abortSignal ? AbortSignal.any([abortSignal, lifetime.signal]) : lifetime.signal;
    try {
      const session = await this.#client.stt.realtime.connect({
        model: this.#listening.name,
        options: { ...this.#listening.options, ...options },
        abortSignal: signal,
        sampleRate,
        tuning,
      });
      signal.throwIfAborted();
      this.#session = session;
      void this.#receive(session);
    } catch (error) {
      if (this.#lifetime === lifetime) this.close();
      throw error;
    }
  }

  async #receive(session: Session) {
    try {
      for await (const event of session.events) {
        if (session !== this.#session) return;
        if (event.type === 'error') throw new Error(event.message);
        if (event.type === 'transcript' && event.is_final !== false) {
          this.#events.emit('writing', { role: 'user', text: event.text });
        }
      }
    } catch (error) {
      if (session === this.#session) {
        const message = error instanceof Error ? error.message : 'Prisma session failed.';
        if (this.#events.listenerCount('error')) this.#events.emit('error', { message });
        else this.logger.error(message);
      }
    } finally {
      if (session === this.#session) this.close();
    }
  }

  override async send(audio: NodeJS.ReadableStream | Int16Array | Uint8Array) {
    const session = this.#session;
    if (!session) throw new Error('Connect to Prisma before sending audio.');
    if (ArrayBuffer.isView(audio)) {
      return session.sendAudio(new Uint8Array(audio.buffer, audio.byteOffset, audio.byteLength));
    }
    if (this.#lifetime && audio instanceof Readable) addAbortSignal(this.#lifetime.signal, audio);
    for await (const chunk of audio) {
      if (!(chunk instanceof Uint8Array)) throw new TypeError('Expected PCM bytes.');
      await session.sendAudio(chunk);
    }
  }

  /** Flush the current utterance without ending the session. */
  async commit() {
    if (!this.#session) throw new Error('Connect to Prisma before committing audio.');
    await this.#session.commit();
  }

  override close() {
    this.#session?.close();
    this.#session = undefined;
    this.#lifetime?.abort();
    this.#lifetime = undefined;
  }
}
