import { MastraVoice } from '@mastra/core/voice';
import { gnani } from 'gnani-ai';
import { expect, it } from 'vitest';

it('loads Mastra voice and Gnani without credentials', () => {
  expect(MastraVoice).toBeTypeOf('function');
  expect(gnani.tts.supportedVoices('timbre-v3.0')).toContain('Shivani');
});
