type AlertEnv = { BOT_TOKEN?: string };
type AlertContext = { waitUntil(promise: Promise<unknown>): void };
const recentAlerts = new Map<string, number>();

export function queueAdminAlert(
  context: AlertContext | undefined,
  env: AlertEnv,
  request: Request,
  details: { category: string; status: number; message: string; userId?: string | null },
): void {
  if (!context || !env.BOT_TOKEN) return;
  const key = `${details.category}:${details.status}:${details.userId ?? "anonymous"}`;
  const now = Date.now();
  const previous = recentAlerts.get(key) ?? 0;
  if (now - previous < 60_000) return;
  recentAlerts.set(key, now);
  if (recentAlerts.size > 500) {
    for (const [entry, time] of recentAlerts) if (now - time > 60_000) recentAlerts.delete(entry);
  }

  const userAgent = (request.headers.get("user-agent") ?? "unknown").slice(0, 180);
  const text = [
    "⚠️ Qubo — خطای درخواست کاربر",
    `مسیر: ${new URL(request.url).pathname}`,
    `نوع: ${details.category}`,
    `وضعیت: ${details.status}`,
    `کاربر: ${details.userId ?? "احراز هویت نشده"}`,
    `جزئیات: ${details.message.slice(0, 500)}`,
    `مرورگر: ${userAgent}`,
    `زمان: ${new Date().toISOString()}`,
  ].join("\n");

  context.waitUntil((async () => {
    try {
      const response = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: "7431567147", text, disable_web_page_preview: true }),
        signal: AbortSignal.timeout(4000),
      });
      if (!response.ok) console.error("[admin-alert] Telegram send failed", response.status);
    } catch (error) {
      console.error("[admin-alert] Telegram notification failed", error instanceof Error ? error.message : "unknown");
    }
  })());
}
