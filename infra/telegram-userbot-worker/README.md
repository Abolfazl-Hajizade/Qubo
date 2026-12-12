# Telegram userbot worker (isolated workspace)

This workspace is isolated from the Qubo game application and the existing production Worker `qubo-userbot-lab`.

## Implemented

- Go/WASM runtime loader and `/wasm-probe`.
- Patched MTProto bridge with a JavaScript update callback.
- Durable Object session owner with authenticated `POST /userbot/start` and `GET /userbot/status`.
- Session restore via `TELEGRAM_SESSION`, personal-account verification, and resolution of `@zero_d4y` to a numeric user ID.
- Update filtering by exact sender ID, private-chat-only reply, and Durable Object message deduplication.
- CI builds patched WASM and validates Wrangler bundling.

## Required Cloudflare secret bindings

The isolated Worker must have `TELEGRAM_API_ID`, `TELEGRAM_API_HASH`, `TELEGRAM_SESSION`, and `ADMIN_SECRET` configured before it can connect. Cloudflare does not expose existing secret values for copying from another Worker, so they cannot be transferred programmatically from `qubo-userbot-lab`. Never place them in Git or chat.

## Test and deployment status

CI validates syntax, unit tests, patched Go/WASM compilation, and Wrangler bundle construction. It cannot authenticate to the user's Telegram account. A successful `/userbot/start` and `/userbot/status` response is required before claiming that the account is connected.

This experimental Worker is not deployed over `qubo-userbot-lab`. The current reply text is a conservative receipt acknowledgment and only replies to direct private messages from `@zero_d4y`.

## Free-plan limitation

Cloudflare Workers do not provide an always-running process. Outbound WebSocket connections in Durable Objects can be interrupted; periodic reconnect and Telegram update-difference recovery are still required. Continuous, gap-free 24/7 operation on the Free plan is not guaranteed.
