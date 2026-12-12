# Telegram MTProto worker (isolated workspace)

This is an isolated implementation area for the personal-account Telegram client. It is separate from the Qubo game application and from the existing production Worker `qubo-userbot-lab`.

## Implemented in this branch

- A transport-independent incoming-message gate in `src/handler.js`.
- Strict sender matching against a **numeric Telegram user ID**, not a mutable username.
- Rejection of outgoing and service messages.
- Durable-storage-based deduplication to avoid duplicate replies after redelivery.
- Node built-in tests for filtering and deduplication.

Run tests with `npm test`.

## Still blocked: MTProto transport and update adapter

Two candidate libraries were inspected:

1. `@mtgo-labs/wasm` supports a pre-authenticated `sessionString` and WebSocket transport, but its published JavaScript bridge exposes RPC and message-send methods without exposing the incoming MTProto update stream needed by a listening userbot.
2. `teleproto` has the desired incoming-event API, but its own FAQ says it is currently a server-side Node.js library built around Node networking APIs; Cloudflare Workers are not a supported runtime.

Therefore actual MTProto login, live update streaming, username-to-user-ID resolution, and production reply delivery are **not implemented**. The experimental Worker entry point intentionally returns HTTP 501 rather than falsely reporting a connected account.

## Target behavior

- Restore the existing Cloudflare secret `TELEGRAM_SESSION` without printing or committing it.
- Resolve `@zero_d4y` to a numeric Telegram user ID at startup.
- Feed MTProto incoming updates into `createIncomingMessageHandler`.
- Send a reply only after the strict sender check passes.
- Persist Telegram update state (`pts/qts/seq`) and reconcile gaps after reconnects.

## Safety and deployment

- Never commit Telegram sessions, API hashes, bot tokens, or Cloudflare secrets.
- Do not deploy this experimental worker over `qubo-userbot-lab`.
- Do not enable paid Cloudflare services or create billable resources.
- Do not claim the account is connected until a real authorized-session test and message round-trip from `@zero_d4y` succeed.

## Runtime constraints

Cloudflare Workers do not provide an always-running process. Outbound WebSocket connections in Durable Objects are not hibernatable and can be interrupted; reconnect and Telegram update-difference recovery are required. Continuous, gap-free 24/7 operation on the Free plan is not guaranteed.
