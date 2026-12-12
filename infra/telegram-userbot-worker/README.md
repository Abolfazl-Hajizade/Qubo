# Telegram MTProto worker (isolated workspace)

This directory is an isolated implementation area for the personal-account Telegram client. It is intentionally separate from the Qubo game application and from the existing `qubo-userbot-lab` Worker.

## Target behavior

- Authenticate using the existing Cloudflare secret `TELEGRAM_SESSION` (never commit or print it).
- Listen to incoming Telegram updates using MTProto.
- Respond only to messages whose sender resolves to the account `@zero_d4y`.
- Persist update state and deduplicate processed messages so reconnects do not cause repeated replies.
- Keep the existing production Worker untouched until the implementation passes its tests.

## Research findings (2026-12-12)

The candidate `@mtgo-labs/wasm` package (MIT) provides a Go/WebAssembly MTProto client and supports `sessionString`, Telegram WebSocket transport, and Worker-oriented compressed WASM delivery.

However, its currently published JavaScript bridge exposes connection, RPC, and message-send methods but does **not** expose an incoming-update callback/stream. That is a blocker for a real listening userbot: polling message history is not an equivalent substitute for MTProto push updates and can miss or duplicate messages.

The package's documented loader also assumes a browser-oriented bootstrap path. Worker compatibility must be tested rather than assumed. Therefore this workspace does not claim that authentication or listening already works.

## Safety / deployment rules

- Never place Telegram sessions, API hashes, bot tokens, or Cloudflare secrets in this repository.
- Do not deploy this experimental worker over `qubo-userbot-lab`.
- Do not enable paid Cloudflare services or create billable resources.
- Do not report the account as connected until a real authorized-session test and a message round-trip from `@zero_d4y` succeed.

## Next engineering task

Build or adapt a Worker-compatible MTProto bridge that exposes incoming updates and supports Telegram update-state reconciliation (`pts/qts/seq`). Then add tests for session restoration, sender filtering, deduplication, reconnect recovery, and message sending before any production deployment.
