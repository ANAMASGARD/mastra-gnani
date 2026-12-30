import { Agent } from '@mastra/core/agent';
import { GnaniVoice } from 'mastra-gnani';

export function createGuide() {
  const voice = new GnaniVoice({ timeoutMs: 30000, maxRetries: 0 });
  const agent = new Agent({
    id: 'tara',
    name: 'Tara',
    instructions: [
      'You are Tara, a friendly travel guide. Answer the question directly in one short spoken sentence, at most 28 words.',
      'Use recent turns to resolve follow-up questions. Always answer English questions in English. Only answer in Hindi (Devanagari) when the latest question is in Hindi or explicitly asks for Hindi.',
      'Speak naturally. Avoid markdown, emoji and lists. Never claim to have live booking or timetable information.',
    ].join(' '),
    model: 'gnani/evon-v3.5',
    voice,
  });
  return { agent, voice };
}
