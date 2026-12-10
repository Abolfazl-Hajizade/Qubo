import type { D1Like } from "../_shared/bans";

type Env = {
  BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  AI_SERVICE?: { fetch(request: Request): Promise<Response> };
  DB?: D1Like;
  AI_DB?: D1Like;
};

type TelegramUpdate = {
  message?: {
    from?: { id?: number };
    chat?: { id?: number; type?: string };
    text?: string;
  };
  inline_query?: {
    id: string;
    query?: string;
  };
};

const ADMIN_TELEGRAM_ID = "7431567147";

async function sendTelegramMessage(botToken: string, chatId: number, text: string): Promise<boolean> {
  const response = await fetch("https://api.telegram.org/bot" + botToken + "/sendMessage", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
  return response.ok;
}

function safeText(value: unknown, fallback: string): string {
  const text = String(value ?? "").replace(/[\r\n\t]+/g, " ").trim();
  return (text || fallback).slice(0, 80);
}


type BanRow = { telegram_user_id: string; reason: string; banned_at: string };
type DeletionRow = {
  telegram_user_id: string; username: string | null; first_name: string | null;
  last_name: string | null; display_name: string | null; reason: string;
  deleted_by: string; deleted_sections: string; deleted_at: string;
};

const ALLOWED_AI_EMOJIS = new Set([
  "😂", "🤣", "😑", "😕", "😡", "😭", "😒", "❤️", "🥹", "😈",
  "🔪", "🤮", "🫤", "💋", "🥲", "😍", "🙂", "🥺", "🥱", "🫶",
  "👍", "🖕", "👀", "🫦", "🙊", "🌷", "🌹", "🌸", "🥀", "❤️‍🩹",
  "💔", "🤍", "💜",
]);

function stripModelControlTokens(value: string): string {
  // Remove visible model control markers such as <|constrain|>, <|channel|>, and <|...|>.
  return value
    .replace(/<\\|[a-zA-Z0-9_:-]{1,80}\\|>/gu, "")
    .replace(/[ \\t]{2,}/g, " ")
    .replace(/\\n{3,}/g, "\\n\\n")
    .trim();
}
function filterAiEmojis(value: string): string {
  const segmenter = new Intl.Segmenter("fa", { granularity: "grapheme" });
  return Array.from(segmenter.segment(value), ({ segment }) => {
    const isEmoji = /[\p{Extended_Pictographic}\p{Regional_Indicator}]/u.test(segment) || segment.includes("\u20e3");
    return isEmoji && !ALLOWED_AI_EMOJIS.has(segment) ? "" : segment;
  }).join("").replace(/[ \t]{2,}/g, " ").replace(/ +([،؛؟!])/g, "$1");
}

function splitTelegramText(lines: string[], maxLength = 3500): string[] {
  const chunks: string[] = [];
  let current = "";
  for (const line of lines) {
    const next = current ? current + "\n" + line : line;
    if (next.length > maxLength && current) { chunks.push(current); current = line; }
    else current = next;
  }
  if (current) chunks.push(current);
  return chunks;
}


type AiMessageRow = { role: "user" | "assistant"; content: string };

function compressAiHistory(history: AiMessageRow[]): string {
  const olderMessages = history.slice(0, Math.max(0, history.length - 4));
  const durablePattern = /(ترجیح|دوست دارم|علاقه|از این به بعد|یادت|یادآوری|اسمم|نامم|شغلم|پروژه|هدف|تصمیم|قرار شد|نمی‌خوام|قانون|دستور|مهم)/u;
  const candidates: Array<{ role: "user" | "assistant"; text: string; score: number; index: number }> = [];
  const seen = new Set<string>();

  olderMessages.forEach((message, index) => {
    const sentences = message.content
      .split(/[.!؟?\n]+/u)
      .map(sentence => sentence.replace(/\s+/gu, " ").trim())
      .filter(sentence => sentence.length >= 24 && sentence.length <= 320);

    for (const sentence of sentences) {
      const normalized = sentence.toLocaleLowerCase("fa");
      if (seen.has(normalized)) continue;
      seen.add(normalized);

      let score = message.role === "user" ? 2 : 0;
      if (durablePattern.test(sentence)) score += 5;
      if (sentence.length >= 40 && sentence.length <= 220) score += 1;
      if (/\d/u.test(sentence)) score += 1;
      candidates.push({ role: message.role, text: sentence, score, index });
    }
  });

  const selected = candidates
    .sort((a, b) => b.score - a.score || b.index - a.index)
    .slice(0, 6)
    .sort((a, b) => a.index - b.index);

  let summary = selected
    .map(item => (item.role === "user" ? "کاربر" : "پاسخ قبلی") + ": " + item.text)
    .join("\n")
    .slice(0, 1600);

  if (!summary && olderMessages.length) {
    summary = olderMessages
      .slice(-2)
      .map(item => (item.role === "user" ? "کاربر" : "پاسخ قبلی") + ": " + item.content.slice(0, 220))
      .join("\n")
      .slice(0, 500);
  }

  return summary;
}
type AiConversationRow = { id: string; title: string; updated_at: string; message_count: number };

async function createAiConversation(db: D1Like, telegramUserId: string): Promise<string> {
  const id = crypto.randomUUID();
  await db.batch([
    db.prepare(
      "INSERT INTO ai_conversations (id, telegram_user_id, title) VALUES (?, ?, 'گفتگوی جدید')"
    ).bind(id, telegramUserId),
    db.prepare(
      "INSERT INTO ai_admin_state (telegram_user_id, active_conversation_id, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP) " +
      "ON CONFLICT(telegram_user_id) DO UPDATE SET active_conversation_id = excluded.active_conversation_id, updated_at = CURRENT_TIMESTAMP"
    ).bind(telegramUserId, id),
  ]);
  return id;
}

async function getActiveAiConversation(db: D1Like, telegramUserId: string): Promise<string> {
  const active = await db.prepare(
    "SELECT s.active_conversation_id AS id FROM ai_admin_state s " +
    "JOIN ai_conversations c ON c.id = s.active_conversation_id " +
    "WHERE s.telegram_user_id = ?"
  ).bind(telegramUserId).first<{ id: string }>();
  return active?.id ?? createAiConversation(db, telegramUserId);
}

async function saveAiExchange(
  db: D1Like,
  conversationId: string,
  userText: string,
  assistantText: string
): Promise<void> {
  await db.batch([
    db.prepare(
      "INSERT INTO ai_messages (conversation_id, role, content) VALUES (?, 'user', ?)"
    ).bind(conversationId, userText),
    db.prepare(
      "INSERT INTO ai_messages (conversation_id, role, content) VALUES (?, 'assistant', ?)"
    ).bind(conversationId, assistantText),
    db.prepare(
      "UPDATE ai_conversations SET title = CASE WHEN title = 'گفتگوی جدید' THEN substr(?, 1, 80) ELSE title END, " +
      "updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(userText, conversationId),
  ]);
}

async function listAiConversations(db: D1Like, telegramUserId: string): Promise<AiConversationRow[]> {
  const result = await db.prepare(
    "SELECT c.id, c.title, c.updated_at, COUNT(m.id) AS message_count " +
    "FROM ai_conversations c LEFT JOIN ai_messages m ON m.conversation_id = c.id " +
    "WHERE c.telegram_user_id = ? GROUP BY c.id ORDER BY c.updated_at DESC LIMIT 10"
  ).bind(telegramUserId).all<AiConversationRow>();
  return result.results ?? [];
}

async function isAiPaused(db: D1Like, telegramUserId: string): Promise<boolean> {
  const state = await db.prepare(
    "SELECT is_paused FROM ai_runtime_state WHERE telegram_user_id = ?"
  ).bind(telegramUserId).first<{ is_paused: number }>();
  return Number(state?.is_paused ?? 0) === 1;
}

async function pauseAi(db: D1Like, telegramUserId: string, reason: string): Promise<void> {
  await db.prepare(
    "INSERT INTO ai_runtime_state (telegram_user_id, is_paused, last_error, updated_at) VALUES (?, 1, ?, CURRENT_TIMESTAMP) " +
    "ON CONFLICT(telegram_user_id) DO UPDATE SET is_paused = 1, last_error = excluded.last_error, updated_at = CURRENT_TIMESTAMP"
  ).bind(telegramUserId, reason.slice(0, 500)).run();
}

async function resumeAi(db: D1Like, telegramUserId: string): Promise<void> {
  await db.prepare(
    "INSERT INTO ai_runtime_state (telegram_user_id, is_paused, last_error, updated_at) VALUES (?, 0, NULL, CURRENT_TIMESTAMP) " +
    "ON CONFLICT(telegram_user_id) DO UPDATE SET is_paused = 0, last_error = NULL, updated_at = CURRENT_TIMESTAMP"
  ).bind(telegramUserId).run();
}

async function sendBanAndDeletionLists(env: Env, chatId: number): Promise<boolean> {
  if (!env.BOT_TOKEN || !env.DB) return false;
  const [bannedResult, deletionResult] = await Promise.all([
    env.DB.prepare("SELECT telegram_user_id, reason, banned_at FROM banned_users ORDER BY banned_at DESC")
      .bind().all<BanRow>(),
    env.DB.prepare(
      "SELECT telegram_user_id, username, first_name, last_name, display_name, reason, deleted_by, deleted_sections, deleted_at " +
      "FROM user_deletion_audit ORDER BY deleted_at DESC, id DESC"
    ).bind().all<DeletionRow>(),
  ]);
  const banned = bannedResult.results ?? [];
  const deleted = deletionResult.results ?? [];
  const lines = [
    "🚫 کاربران مسدودشده Qubo: " + banned.length, "",
    ...(banned.length ? banned.map((u, i) => [
      (i + 1) + ". " + safeText(u.telegram_user_id, "بدون شناسه"),
      "دلیل: " + safeText(u.reason, "ثبت نشده"),
      "زمان مسدودسازی: " + safeText(u.banned_at, "نامشخص"),
    ].join("\n")) : ["موردی ثبت نشده است."]),
    "", "🗑 سابقه حذف کاربران Qubo: " + deleted.length, "",
    ...(deleted.length ? deleted.map((u, i) => {
      const fullName = [u.first_name, u.last_name].filter(Boolean).join(" ").trim();
      const name = safeText(fullName, safeText(u.display_name, "بدون نام"));
      const username = u.username ? "@" + safeText(u.username, "نامشخص") : "ثبت نشده";
      let sections = "نامشخص";
      try {
        const parsed = JSON.parse(u.deleted_sections);
        if (Array.isArray(parsed)) sections = parsed.map(x => safeText(x, "")).join(", ") || "ثبت نشده";
      } catch { sections = safeText(u.deleted_sections, "نامشخص"); }
      return [
        (i + 1) + ". " + name, "🆔 " + safeText(u.telegram_user_id, "بدون شناسه"),
        "👤 " + username, "دلیل: " + safeText(u.reason, "ثبت نشده"),
        "عامل حذف: " + safeText(u.deleted_by, "نامشخص"),
        "زمان حذف: " + safeText(u.deleted_at, "نامشخص"),
        "بخش‌های پاک‌شده: " + sections,
      ].join("\n");
    }) : ["موردی ثبت نشده است."]),
  ];
  for (const chunk of splitTelegramText(lines)) {
    if (!(await sendTelegramMessage(env.BOT_TOKEN, chatId, chunk))) return false;
  }
  return true;
}

async function sendMemberList(env: Env, chatId: number): Promise<boolean> {
  if (!env.BOT_TOKEN || !env.DB) return false;

  const rows = await env.DB.prepare(
    "SELECT l.telegram_user_id, t.username, " +
    "TRIM(COALESCE(t.first_name, '') || ' ' || COALESCE(t.last_name, '')) AS telegram_name, " +
    "l.display_name, l.best_score " +
    "FROM leaderboard l LEFT JOIN telegram_users t ON t.telegram_user_id = l.telegram_user_id " +
    "ORDER BY COALESCE(l.best_score, 0) DESC, l.updated_at DESC"
  ).bind().all<{
    telegram_user_id: string;
    username: string | null;
    telegram_name: string;
    display_name: string | null;
    best_score: number | null;
  }>();

  const players = rows.results ?? [];
  const lines = [
    "👥 فهرست بازیکنان Qubo — " + players.length + " نفر",
    "",
    ...players.map((player, index) => {
      const name = safeText(player.telegram_name, safeText(player.display_name, "بدون نام"));
      const username = player.username ? "@" + safeText(player.username, "ندارد") : "ندارد";
      const score = player.best_score == null ? "ثبت نشده" : String(Number(player.best_score) || 0);
      return [
        (index + 1) + ". " + name,
        "🆔 " + player.telegram_user_id,
        "👤 " + username,
        "🏆 آخرین رکورد ثبت‌شده: " + score,
      ].join("\n");
    }),
  ];

  const chunks: string[] = [];
  let current = "";
  for (const line of lines) {
    const next = current ? current + "\n" + line : line;
    if (next.length > 3500 && current) {
      chunks.push(current);
      current = line;
    } else {
      current = next;
    }
  }
  if (current) chunks.push(current);

  for (const chunk of chunks) {
    if (!(await sendTelegramMessage(env.BOT_TOKEN, chatId, chunk))) return false;
  }
  return true;
}

export async function onRequestPost({
  request,
  env,
}: {
  request: Request;
  env: Env;
}): Promise<Response> {
  if (!env.BOT_TOKEN) {
    return new Response("Bot is not configured", { status: 500 });
  }

  // Fail closed: never process webhook updates unless the secret is configured
  // and the request carries Telegram's matching secret header.
  if (!env.TELEGRAM_WEBHOOK_SECRET) {
    return new Response("Webhook secret is not configured", { status: 503 });
  }
  if (
    request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.TELEGRAM_WEBHOOK_SECRET
  ) {
    return new Response("Unauthorized", { status: 401 });
  }

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const gameUrl = "https://qubo-c0i.pages.dev/qubo/index.html";

  if (update.inline_query) {
    const inlineResponse = await fetch(
      "https://api.telegram.org/bot" + env.BOT_TOKEN + "/answerInlineQuery",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          inline_query_id: update.inline_query.id,
          results: [
            {
              type: "article",
              id: "qubo-game",
              title: "🎮 Play Qubo",
              description: "بازی Qubo را در چت بفرست",
              input_message_content: {
                message_text: "🎮 بیا Qubo بازی کنیم!",
              },
              reply_markup: {
                inline_keyboard: [
                  [
                    {
                      text: "▶️ Play Qubo",
                      web_app: { url: gameUrl },
                    },
                  ],
                ],
              },
            },
          ],
          cache_time: 0,
          is_personal: true,
        }),
      },
    );

    if (!inlineResponse.ok) {
      return new Response("Telegram inline query failed", { status: 502 });
    }

    return new Response("ok");
  }

  const message = update.message;
  const chatId = message?.chat?.id;
  const senderId = message?.from?.id;
  const text = message?.text?.trim() ?? "";

  // Keep AI conversations private and isolated per Telegram user.
  const isPrivateChat =
    message?.chat?.type === "private" &&
    senderId !== undefined &&
    chatId !== undefined &&
    String(chatId) === String(senderId);
  const isAdminPrivateChat =
    isPrivateChat && String(senderId) === ADMIN_TELEGRAM_ID;

  // Handle /start before AI pause checks so the bot can always be restarted.
  if (chatId !== undefined && /^\/start(?:@\w+)?(?:\s|$)/i.test(text)) {
    if (isPrivateChat && env.AI_DB) {
      await resumeAi(env.AI_DB, String(senderId));
    }
    const telegramResponse = await fetch(
      "https://api.telegram.org/bot" + env.BOT_TOKEN + "/sendMessage",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: "به بازی Qubo خوش اومدی! برای شروع روی دکمه زیر بزن 👇",
          reply_markup: {
            inline_keyboard: [
              [{ text: "🎮 شروع بازی Qubo", web_app: { url: gameUrl } }],
              [{ text: "▶️ play Qubo", web_app: { url: gameUrl } }],
            ],
          },
        }),
      },
    );
    if (!telegramResponse.ok) return new Response("Telegram API request failed", { status: 502 });
    return new Response("ok");
  }

  // Telegram chat updates do not contain WebApp initData. The sender's ID is
  // supplied in the update; only answer in the admin's own private chat.
  if (
    /^\/ban(?:@\w+)?(?:\s|$)/i.test(text) &&
    message?.chat?.type === "private" &&
    senderId !== undefined &&
    String(senderId) === ADMIN_TELEGRAM_ID &&
    chatId !== undefined &&
    String(chatId) === ADMIN_TELEGRAM_ID
  ) {
    const sent = await sendBanAndDeletionLists(env, chatId);
    if (!sent) return new Response("Could not send ban and deletion lists", { status: 502 });
    return new Response("ok");
  }

  if (
    text === "/member" &&
    message?.chat?.type === "private" &&
    senderId !== undefined &&
    String(senderId) === ADMIN_TELEGRAM_ID &&
    chatId !== undefined &&
    String(chatId) === ADMIN_TELEGRAM_ID
  ) {
    const sent = await sendMemberList(env, chatId);
    if (!sent) return new Response("Could not send member list", { status: 502 });
    return new Response("ok");
  }

  // Private-chat conversation controls and AI chat. Each user has an isolated history.
  if (isPrivateChat && /^\/newchat(?:@\w+)?(?:\s|$)/i.test(text)) {
    if (!env.AI_DB) {
      await sendTelegramMessage(env.BOT_TOKEN, chatId, "اتصال حافظهٔ هوش مصنوعی هنوز تنظیم نشده است.");
      return new Response("AI database is not configured", { status: 503 });
    }
    await createAiConversation(env.AI_DB, String(senderId));
    await sendTelegramMessage(env.BOT_TOKEN, chatId, "گفت‌وگوی تازه ساخته شد. از این پیام به بعد حافظهٔ مکالمه از نو شروع می‌شود.");
    return new Response("ok");
  }

  if (isPrivateChat && /^\/history(?:@\w+)?(?:\s|$)/i.test(text)) {
    if (!env.AI_DB) {
      await sendTelegramMessage(env.BOT_TOKEN, chatId, "اتصال حافظهٔ هوش مصنوعی هنوز تنظیم نشده است.");
      return new Response("AI database is not configured", { status: 503 });
    }
    const conversations = await listAiConversations(env.AI_DB, String(senderId));
    const lines = conversations.length
      ? conversations.map((item, index) =>
          (index + 1) + ". " + safeText(item.title, "گفتگوی جدید") +
          " — " + Number(item.message_count || 0) + " پیام" +
          " — " + safeText(item.updated_at, "زمان نامشخص")
        )
      : ["هنوز گفت‌وگویی ذخیره نشده است."];
    await sendTelegramMessage(env.BOT_TOKEN, chatId, "🗂 تاریخچهٔ ۱۰ گفت‌وگوی اخیر:\n\n" + lines.join("\n"));
    return new Response("ok");
  }

  if (
    isPrivateChat &&
    text.length > 0 &&
    !text.startsWith("/")
  ) {
    const telegramUserId = String(senderId);
    if (!env.AI_DB) {
      return new Response("AI database is not configured", { status: 503 });
    }

    // Once an AI error occurs, stop processing further chat messages silently.
    // /start above is the explicit recovery command.
    if (await isAiPaused(env.AI_DB, telegramUserId)) {
      return new Response("AI is paused after a previous error");
    }

    const aiService = env.AI_SERVICE;
    if (!aiService) {
      await pauseAi(env.AI_DB, telegramUserId, "AI_SERVICE binding is not configured");
      await sendTelegramMessage(env.BOT_TOKEN, chatId, "فعلاً نمی‌تونم جواب بدم، یکم بعد دوباره امتحان کن");
      return new Response("Workers AI service binding is not configured", { status: 503 });
    }

    if (text.length > 6000) {
      await sendTelegramMessage(env.BOT_TOKEN, chatId, "پیامت خیلی طولانیه؛ لطفاً کوتاه‌تر بفرست.");
      return new Response("Message too long");
    }

    try {
      const conversationId = await getActiveAiConversation(env.AI_DB, telegramUserId);
      const historyResult = await env.AI_DB.prepare(
        "SELECT role, content FROM ai_messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 12"
      ).bind(conversationId).all<AiMessageRow>();
      const history = (historyResult.results ?? []).reverse();

      // Compress older history deterministically, while keeping the latest four messages intact.
      // Full original messages remain stored in D1; only this reduced context goes to the model.
      const historyContext = compressAiHistory(history);
      const recentHistory = history.slice(-4);
      const messages = [
        ...recentHistory.map(item => ({
          role: item.role,
          content: item.content.slice(0, 2500),
        })),
        { role: "user" as const, content: text },
      ];

      const aiResponse = await aiService.fetch(new Request("https://qubo-ai-engine.internal/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ context: historyContext, messages }),
      }));

      if (!aiResponse.ok) {
        const errorBody = (await aiResponse.text()).slice(0, 900);
        console.error("Workers AI service error", aiResponse.status, errorBody);
        await pauseAi(env.AI_DB, telegramUserId, "Workers AI " + aiResponse.status + ": " + errorBody);
        await sendTelegramMessage(
          env.BOT_TOKEN,
          chatId,
          "فعلاً نمی‌تونم جواب بدم، یکم بعد دوباره امتحان کن"
        );
        return new Response("Workers AI request failed", { status: 502 });
      }

      const aiData = await aiResponse.json() as { answer?: string };
      const rawAnswer = stripModelControlTokens(String(aiData.answer ?? ""));
      // Enforce the user's emoji allowlist in code, not only through model instructions.
      const answer = filterAiEmojis(rawAnswer);

      if (!answer) {
        await sendTelegramMessage(env.BOT_TOKEN, chatId, "این بار پاسخی دریافت نکردم؛ لطفاً دوباره پیام بده.");
        return new Response("Empty Workers AI response", { status: 502 });
      }

      // Save both sides together only after Workers AI returned a usable answer.
      await saveAiExchange(env.AI_DB, conversationId, text, answer);

      const sent = await sendTelegramMessage(env.BOT_TOKEN, chatId, answer.slice(0, 3900));
      if (!sent) return new Response("Could not send AI response", { status: 502 });
      return new Response("ok");
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      console.error("AI conversation integration error", detail);
      await pauseAi(env.AI_DB, telegramUserId, detail);
      await sendTelegramMessage(
        env.BOT_TOKEN,
        chatId,
        "فعلاً نمی‌تونم جواب بدم، یکم بعد دوباره امتحان کن"
      );
      return new Response("Workers AI conversation integration error", { status: 502 });
    }
  }

  return new Response("ok");
}
