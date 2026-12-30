# Tara, a Next.js voice agent

Ask a question in Chrome, let Tara speak, then ask a follow-up in English or Hindi.
The demo uses the local `mastra-gnani` build. No registry release of this package is required.

## Run locally

Use Node.js 22.13+ and the pnpm version in `package.json`. From the repository root, run

```sh
pnpm install --frozen-lockfile
pnpm build
cd demo
pnpm install --frozen-lockfile
```

Set `GNANI_API_KEY` in the server environment or in an ignored `demo/.env.local` file.
Use a key with access to Prisma, Evon and Timbre. Never prefix it with `NEXT_PUBLIC_`.
Then run `pnpm dev` from `demo/` and open [the local app](http://127.0.0.1:3000) in Chrome.

For a production build, run `pnpm check`, `pnpm build` and `pnpm start` in this directory.
Rebuild the root package after editing the adapter. The demo links to its compiled exports.

## Try a conversation

1. Select **Tap to talk** and allow the microphone. Ask “I have a morning in Jaipur. Which pink palace is famous for its little windows?” Select **Send recording**. The mic stops automatically after 25 seconds.
2. After the reply, ask “How many windows does it have, and why were they built?” Check whether Tara understands “it” from the earlier turn.
3. Switch languages with “अब यही बात मुझे हिंदी में समझाओ।” Check the spoken answer and the transcript.
4. Use the speaker button to replay an answer locally. Select **New chat** to cancel a turn and clear the conversation.

These are live, billable calls. Answers can vary. This is a turn-based example for local use.
Use localhost or HTTPS for microphone access. Add authentication, usage limits and request size limits at the server boundary before exposing it to others.

## How it works

- [The browser](app/page.tsx) records each turn and [converts the audio](lib/audio.ts) to 16 kHz mono WAV. The previous 12 messages at most go with each request. Audio and text for replay live in this tab's memory.
- [The Next.js route](app/api/turn/route.ts) calls Prisma v3.0 through `agent.voice.listen()`. It sends the transcript to the browser, then calls `agent.generate()` with the conversation. Timbre v3.0 speaks the reply. The browser receives one complete audio clip.
- [The agent](lib/agent.ts) uses [Mastra's Gnani model ID](https://mastra.ai/models/providers/gnani) for Evon v3.5 and `GnaniVoice` from this community package. The [Next.js integration](https://mastra.ai/integrations/frameworks/next-js) runs on the server. Only the server contacts Gnani.

Audio and conversation text are sent to Gnani for processing. This demo has no database and does not use the batch download API. Clearing the tab does not delete provider-side records.
