/**
 * Experimental entry point only.
 *
 * The MTProto update bridge is not implemented yet. This endpoint deliberately
 * reports that state instead of pretending that a Telegram user session is live.
 */
export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json({
        ok: true,
        service: "qubo-telegram-userbot-experiment",
        mtprotoImplemented: false,
        listening: false,
      });
    }

    return Response.json(
      { ok: false, error: "MTProto update bridge is not implemented yet." },
      { status: 501 },
    );
  },
};
