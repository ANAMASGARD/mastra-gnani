import { Readable } from 'node:stream';
import { buffer, text } from 'node:stream/consumers';
import { MastraVoice } from '@mastra/core/voice';
import {
  createGnani,
  type GnaniProviderSettings,
  type GnaniSpeechInput,
  type GnaniTimbreModelId,
  type GnaniTranscriptionModelId,
  type GnaniTranscriptionOptions,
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

export interface SpeakOptions extends SpeechSettings {
  speaker?: string;
  abortSignal?: AbortSignal;
}

export class GnaniVoice extends MastraVoice<unknown, SpeakOptions, ListenOptions> {
  readonly #client;
  readonly #listening;
  readonly #speech;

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
    const { speaker = this.speaker, abortSignal } = options;
    abortSignal?.throwIfAborted();
    const { name, language, speed, outputFormat, audio_config } = this.#speech;
    const voice = this.#client.tts
      .supportedVoices(name)
      .find((id) => id.toLowerCase() === speaker?.toLowerCase());
    if (!voice) throw new RangeError(`Unknown speaker for ${name}. See getSpeakers().`);

    const audio = await this.#client.tts.synthesize({
      model: name,
      text: typeof input === 'string' ? input : await text(input),
      voice,
      language: options.language ?? language,
      speed: options.speed ?? speed,
      outputFormat: options.outputFormat ?? outputFormat,
      audio_config: options.audio_config ?? audio_config,
      abortSignal,
    });
    return Readable.from([Buffer.from(audio)], { objectMode: false });
  }
}
