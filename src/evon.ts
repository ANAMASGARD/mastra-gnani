import { createGnani, type GnaniProvider, type GnaniProviderSettings } from 'gnani-ai';

/** Use Evon with Gnani's own request settings and X-API-Key-ID authentication. */
export function evon(
  settings: GnaniProviderSettings = {},
): ReturnType<GnaniProvider['languageModel']> {
  return createGnani(settings).languageModel('evon-v3.5');
}
