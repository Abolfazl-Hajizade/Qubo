import { loadMtgoRuntime } from "./wasm-runtime.js";

export { TelegramSession } from "./telegram-session.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json({
        ok: true,
        service: "qubo-telegram-userbot-experiment",
        wasmLoader: "configured",
        mtprotoConnected: false,
      });
    }

    if (url.pathname === "/wasm-probe") {
      try {
        const mtgo = await loadMtgoRuntime(env.ASSETS);
        return Response.json({
          ok: true,
          wasmInstantiated: true,
          createClientAvailable: typeof mtgo.createClient === "function",
          telegramConnected: false,
        });
      } catch (error) {
        return Response.json(
          { ok: false, wasmInstantiated: false, error: error.message },
          { status: 503 },
        );
      }
    }

    return Response.json(
      { ok: false, error: "Use /wasm-probe to verify the patched Go/WASM runtime." },
      { status: 404 },
    );
  },
};
