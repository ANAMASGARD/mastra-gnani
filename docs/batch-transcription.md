# Prisma batch transcript delivery

## Live findings on 2026-12-30

**Gnani's storage permissions blocked the downloads.** Both `prisma-v2.5` and `prisma-v3.0`
finished processing synthetic speech. Webhooks delivered the full transcripts for new jobs.
A direct Node `fetch` check reproduced the [download failure](../README.md#batch-transcription)
independently of Mastra and the SDK.

| Direct request | Observed for each model |
| --- | --- |
| [Job status](https://docs.gnani.ai/api/STTBatch/Get_Job) and [job files](https://docs.gnani.ai/api/STTBatch/Get_Job_Files) with the Gnani API key | Both returned HTTP 200. The job and file were `COMPLETED`. |
| GET the original `transcript_url` without API headers | S3 returned HTTP 403 `AccessDenied` and reported an explicit deny of `s3:GetObject`. |
| List files again within seconds and repeat the GET | The URL was unchanged. S3 returned the same denial. |

The signing time was 0–2 seconds before the S3 response time, well within the
[one-hour URL lifetime](https://docs.gnani.ai/api/STTBatch/Introduction#results-and-polling).
[Signing credentials can expire early](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html).
Here S3 identified an explicit [identity-based policy denial](https://docs.aws.amazon.com/AmazonS3/latest/userguide/troubleshoot-403-errors.html).
Gnani needs to check the effective permissions for the identity that signs the transcript URLs.

The packed Mastra adapter, `gnani-ai` directly and the
[Gnani MCP client](https://github.com/Gnani-AI-Mintlify/gnani-mcp/blob/b142bb2fb4b75de67ba38c15f05df54e74f7292e/src/gnani_mcp/http.py#L351-L364)
reproduced the same denial on both jobs. For the two JavaScript paths, the observed storage
requests used exactly the URL returned by Gnani, with no API headers and credentials omitted.
The [regression tests](../tests/services.test.ts) cover both changed and unchanged links,
job ID retention after a denial and callback registration for both models.

## Recover an existing job

Keep the job ID from `GnaniBatchError.jobId` private. After Gnani restores access, call
`await voice.batch.results(jobId)` to collect the results without uploading again.
Check `result.failed` and verify the expected speech in `result.text`, as in the
[live check](../scripts/live-services.mjs). Gnani returns the text in the
[downloaded JSON](https://docs.gnani.ai/api/STTBatch/Get_Job_Files). Keep signed URLs
private and never send the Gnani key to storage.

[GnaniVoice.batch](../src/voice.ts#L68-L71) exposes the SDK client directly.
[gnani-ai 0.3.0](../pnpm-lock.yaml#L11-L13) omits API headers on
[storage requests](https://github.com/ANAMASGARD/gnani-ai-sdk/blob/774d011e5b8b24163d866f0f0318d406d415b698/src/stt/batch.ts#L141-L159).
On a storage 401 or 403, [results()](https://github.com/ANAMASGARD/gnani-ai-sdk/blob/774d011e5b8b24163d866f0f0318d406d415b698/src/stt/workflow.ts#L105-L173)
refreshes the file list once and retries only if the same file has a different URL.
Persistent failures raise `GnaniBatchError`.

## Webhooks for new jobs

Both models support [best-effort webhooks](https://docs.gnani.ai/api/STTBatch/Introduction#webhooks)
with `transcripts[].full_transcript`. Set an HTTPS `callbackURL` on
[`voice.batch.create()`](https://github.com/ANAMASGARD/gnani-ai-sdk/blob/774d011e5b8b24163d866f0f0318d406d415b698/src/stt/batch.ts#L161-L178),
then call `voice.batch.start(job.job_id)`. Keep polling for the final status.
[`transcribe()`](https://github.com/ANAMASGARD/gnani-ai-sdk/blob/774d011e5b8b24163d866f0f0318d406d415b698/src/stt/workflow.ts#L261-L289)
still attempts the storage download even with a callback.
Gnani documents [callback registration at creation](https://docs.gnani.ai/api/STTBatch/Create_Job)
and no replay endpoint for completed jobs.

## Run the batch voice agent

The [live script](../scripts/live-inventory.mjs) uses a [local receiver](../scripts/batch-webhook.mjs)
for one synthetic recording at a time. It checks the callback path, job ID, model and
completion event, then waits for Gnani to confirm completion before using the text.
Both generations passed the following test with the locally packed package.

| Input | Batch transcript | Local stock tool | Spoken answer checked by Prisma |
| --- | --- | --- | --- |
| Timbre and Prisma v2.5 | Order for 30 notebooks | 17 in stock | Buy 13 notebooks |
| Timbre and Prisma v3.0 | Order for 50 pencils | 18 in stock | Buy 32 pencils |

1. Run `pnpm install --frozen-lockfile` and `pnpm build`. Set `GNANI_API_KEY` in the server environment.
2. Forward a dedicated HTTPS origin you control to `127.0.0.1:8787`. Disable request logging and
   inspection. The receiver binds only to loopback and creates a fresh path for each job.
3. Set `GNANI_BATCH_WEBHOOK_ORIGIN` to the HTTPS origin without a path. Run
   `node scripts/live-inventory.mjs`. This uses billable Gnani calls and two new jobs.
4. Close the forwarding session and unset `GNANI_BATCH_WEBHOOK_ORIGIN` after the run.
   Without that variable, the same command uses short-clip REST transcription.

Keep callback URLs and request bodies private. This single-job demo uses synthetic input and a
read-only tool. For production, authenticate callbacks, store job state durably and handle
duplicates, partial failures and late delivery. A completed status alone does not give you
transcript text.
