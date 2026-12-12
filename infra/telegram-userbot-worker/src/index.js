import { loadMtgoRuntime } from "./wasm-runtime.js";
import { TelegramUserbotDO } from "./telegram-userbot-do.js";

export { TelegramUserbotDO };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return Response.json({ ok: true, service: "qubo-telegram-userbot-experiment", wasmLoader: "configured", mtprotoConnected: false });
    }
    if (url.pathname === "/wasm-probe") {
      try {
        const mtgo = await loadMtgoRuntime(env.ASSETS);
        return Response.json({ ok: true, wasmInstantiated: true, createClientAvailable: typeof mtgo.createClient === "function", telegramConnected: false });
      } catch (error) {
        return Response.json({ ok: false, wasmInstantiated: false, error: error.message }, { status: 503 });
      }
    }
    if (url.pathname === "/userbot/start" || url.pathname === "/userbot/status") {
      const id = env.TELEGRAM_USERBOT.idFromName("personal-account");
      const stub = env.TELEGRAM_USERBOT.get(id);
      const target = new URL(url.pathname === "/userbot/start" ? "/start" : "/status", url);
      return stub.fetch(new Request(target, { method: request.method, headers: request.headers }));
    }
    return Response.json({ ok: false, error: "Unknown endpoint." }, { status: 404 });
  },
};
