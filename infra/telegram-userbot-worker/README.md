# Telegram userbot worker (isolated workspace)

This workspace is isolated from the Qubo game application and the existing production Worker `qubo-userbot-lab`.

## Implemented

- A Go/WASM runtime loader for Cloudflare Workers in `src/wasm-runtime.js`.
- The Worker `/wasm-probe` endpoint now fetches the compressed WASM asset through the `ASSETS` binding, decompresses it, instantiates Go WASM, and verifies that `MTGoWasm.createClient` is exposed.
- CI builds the patched MTProto WASM binary, gzip-compresses it into the Worker asset directory, and runs a Wrangler dry-run bundle validation.
- The transport-independent sender gate and unit tests remain in place.

## Not yet implemented / verified

- A persistent Durable Object session owner and reconnect lifecycle.
- Loading `TELEGRAM_SESSION` into `createClient` and completing a real Telegram login.
- Mapping live MTProto update objects to messages and resolving `@zero_d4y` to a numeric user ID.
- Replying to a real incoming message and reconciling Telegram update state after reconnect.
- A live test in Cloudflare.

The `/wasm-probe` endpoint proves only that the WASM runtime is instantiated; it does **not** claim that a Telegram account is connected.

## Build and test

```sh
npm test
npm run check
```

CI creates `assets/mtgo-wasm.wasm.gz` before Wrangler's dry-run build. The generated WASM artifact is not committed.

## Security and cost

- Never commit Telegram sessions, API hashes, bot tokens, or Cloudflare secrets.
- Do not deploy this experimental worker over `qubo-userbot-lab`.
- Do not create paid resources or upgrade the Cloudflare plan.
- Do not claim a connected account until a real authorized-session login and message round-trip succeed.

Cloudflare Workers do not provide an always-running process. Outbound WebSocket connections in Durable Objects can be interrupted, so reconnect and Telegram update-difference recovery are required. Continuous, gap-free 24/7 operation on the Free plan is not guaranteed.
