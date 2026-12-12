/**
 * Production-route adapter for qubo-userbot-lab.
 *
 * Import into the existing Worker entrypoint and call before its current
 * application router:
 *
 *   import { handleTelegramUserbotRoute } from "./telegram-userbot-route.js";
 *   const userbotResponse = await handleTelegramUserbotRoute(request, env);
 *   if (userbotResponse) return userbotResponse;
 *
 * This module intentionally does not replace the existing Worker entrypoint,
 * routes, Durable Object bindings, or secrets.
 */

const USERBOT_ID = "personal-account";

export async function handleTelegramUserbotRoute(request, env) {
  const url = new URL(request.url);
  if (url.pathname !== "/userbot/start" && url.pathname !== "/userbot/status") {
    return null;
  }

  if (!env.TELEGRAM_USERBOT || typeof env.TELEGRAM_USERBOT.getByName !== "function") {
    return Response.json(
      { ok: false, error: "telegram_userbot_binding_missing" },
      { status: 503 },
    );
  }

  const isStart = url.pathname === "/userbot/start";
  if (isStart && request.method !== "POST") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { allow: "POST" },
    });
  }
  if (!isStart && request.method !== "GET") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { allow: "GET" },
    });
  }

  // The Durable Object validates ADMIN_SECRET for start. Status remains
  // read-only and does not expose session material or account credentials.
  const stub = env.TELEGRAM_USERBOT.getByName(USERBOT_ID);
  const target = new URL(isStart ? "/start" : "/status", "https://telegram-userbot.internal");
  const headers = new Headers();
  if (isStart) {
    const authorization = request.headers.get("authorization");
    if (authorization) headers.set("authorization", authorization);
  }

  try {
    const response = await stub.fetch(new Request(target, {
      method: request.method,
      headers,
    }));
    const body = await response.text();
    return new Response(body, {
      status: response.status,
      headers: {
        "content-type": response.headers.get("content-type") || "application/json; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    console.error("Telegram userbot route failed:", error?.message || error);
    return Response.json(
      { ok: false, error: "telegram_userbot_unavailable" },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
