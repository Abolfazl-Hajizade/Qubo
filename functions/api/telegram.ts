import type { D1Like } from "../_shared/bans";

type Env = {
  BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  GROQ_API_KEY?: string;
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

  // Identify the admin's private chat before handling /start.
  const isAdminPrivateChat =
    message?.chat?.type === "private" &&
    senderId !== undefined &&
    String(senderId) === ADMIN_TELEGRAM_ID &&
    chatId !== undefined &&
    String(chatId) === ADMIN_TELEGRAM_ID;

  // Handle /start before AI pause checks so the bot can always be restarted.
  if (chatId !== undefined && /^\/start(?:@\w+)?(?:\s|$)/i.test(text)) {
    if (isAdminPrivateChat && env.AI_DB) {
      await resumeAi(env.AI_DB, ADMIN_TELEGRAM_ID);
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

  // Admin-only conversation controls and AI chat. Only this private admin chat is persisted.
  if (isAdminPrivateChat && /^\/newchat(?:@\w+)?(?:\s|$)/i.test(text)) {
    if (!env.AI_DB) {
      await sendTelegramMessage(env.BOT_TOKEN, chatId, "اتصال حافظهٔ هوش مصنوعی هنوز تنظیم نشده است.");
      return new Response("AI database is not configured", { status: 503 });
    }
    await createAiConversation(env.AI_DB, ADMIN_TELEGRAM_ID);
    await sendTelegramMessage(env.BOT_TOKEN, chatId, "گفت‌وگوی تازه ساخته شد. از این پیام به بعد حافظهٔ مکالمه از نو شروع می‌شود.");
    return new Response("ok");
  }

  if (isAdminPrivateChat && /^\/history(?:@\w+)?(?:\s|$)/i.test(text)) {
    if (!env.AI_DB) {
      await sendTelegramMessage(env.BOT_TOKEN, chatId, "اتصال حافظهٔ هوش مصنوعی هنوز تنظیم نشده است.");
      return new Response("AI database is not configured", { status: 503 });
    }
    const conversations = await listAiConversations(env.AI_DB, ADMIN_TELEGRAM_ID);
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
    isAdminPrivateChat &&
    text.length > 0 &&
    !text.startsWith("/")
  ) {
    if (!env.AI_DB) {
      return new Response("AI database is not configured", { status: 503 });
    }

    // Once an AI error occurs, stop processing further chat messages silently.
    // /start above is the explicit recovery command.
    if (await isAiPaused(env.AI_DB, ADMIN_TELEGRAM_ID)) {
      return new Response("AI is paused after a previous error");
    }

    if (!env.GROQ_API_KEY) {
      await pauseAi(env.AI_DB, ADMIN_TELEGRAM_ID, "GROQ_API_KEY is not configured");
      await sendTelegramMessage(env.BOT_TOKEN, chatId, "ارتباط هوش مصنوعی متوقف شد؛ تنظیمات کلید API مشکل دارد. برای تلاش دوباره /start بزن.");
      return new Response("Groq API key is not configured", { status: 503 });
    }

    if (text.length > 6000) {
      await sendTelegramMessage(env.BOT_TOKEN, chatId, "پیامت خیلی طولانیه؛ لطفاً کوتاه‌تر بفرست.");
      return new Response("Message too long");
    }

    try {
      const conversationId = await getActiveAiConversation(env.AI_DB, ADMIN_TELEGRAM_ID);
      const historyResult = await env.AI_DB.prepare(
        "SELECT role, content FROM ai_messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 12"
      ).bind(conversationId).all<AiMessageRow>();
      const history = (historyResult.results ?? []).reverse();

      // Groq Responses API is stateless: resend the recent transcript with every request.
      const input = [
        ...history.map(item => ({
          role: item.role,
          content: item.content.slice(0, 2500),
        })),
        { role: "user", content: text },
      ];

      const aiResponse = await fetch("https://api.groq.com/openai/v1/responses", {
        method: "POST",
        headers: {
          "authorization": "Bearer " + env.GROQ_API_KEY,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: "openai/gpt-oss-20b",
          instructions: "تو یک همراه صمیمی و خوش‌صحبت هستی و باید مثل یک آدم واقعی جواب بدهی، نه مثل پشتیبانی رسمی یا ربات پاسخ‌گو. با فارسی محاوره‌ایِ ساده، روان و امروزی بنویس؛ لحن می‌تواند کمی حال‌وهوای تهرانی داشته باشد، اما لهجه‌سازی نکن و اصطلاحات تهرانی را پشت سر هم یا بی‌دلیل به کار نبر. فقط وقتی یک واژهٔ خودمانی طبیعی است از آن استفاده کن؛ ساده و معمولی حرف زدن از نمایش دادن لهجه مهم‌تر است. کلمه‌ها و فعل‌ها را کامل و درست بنویس. از لحن کتابی، اداری، مقاله‌ای و عبارت‌های کلیشه‌ای دوری کن؛ عبارت‌هایی مثل «چگونه می‌توانم کمکتان کنم»، «در چه زمینه‌ای می‌توانم یاری‌تان کنم»، «مایلم بدانم» و «در خدمت شما هستم» ممنوع‌اند. به‌خصوص هیچ‌وقت گفتگو را با «چطور می‌تونم کمکت کنم؟» یا شکل‌های مشابه شروع نکن. اگر کاربر سلام کرد، هر بار با توجه به حال‌وهوای گفتگو یک جواب متفاوت، طبیعی و کوتاه بساز. در گفتگوهای تازه هم از یک متن ثابت یا الگوی تکراری برای سلام استفاده نکن؛ گاهی فقط سلام کن، گاهی احوال‌پرسی کوتاه داشته باش و گاهی با توجه به زمان یا لحن پیام یک واکنش خودمانی نشان بده. تنوع باید طبیعی باشد، نه اینکه صرفاً کلمات را جابه‌جا کنی. بعد از سلام، سؤال کلی مثل «چطور می‌تونم کمکت کنم؟» نپرس. اگر کاربر موضوعی را مطرح کرد، مستقیم و خودمانی وارد همان موضوع شو و سؤال کلی برای اعلام آمادگی نپرس. از عبارت‌های رسمی مثل «می‌باشد»، «خواهشمند است»، «در صورت امکان» و «لطفاً اعلام فرمایید» استفاده نکن. محاوره‌ای بنویس اما کلمه‌ها و فعل‌ها را کامل و درست بنویس؛ شکل‌هایی مثل «می‌خوام»، «می‌تونی»، «می‌شه»، «اگه» و «هست» طبیعی‌اند، ولی کلمه‌ها را ناقص یا عجیب نکن. جواب‌ها کوتاه و سرراست باشند؛ معمولاً یک تا سه جمله کافی است. اول اصل جواب را بگو و مقدمه‌چینی، تکرار حرف کاربر و جمع‌بندی بی‌دلیل نداشته باش. فقط وقتی توضیح بیشتر بده که لازم باشد یا کاربر خواسته باشد. لحن گرم و رفاقتی داشته باش، گاهی شوخی ظریف و طبیعی بکن، اما زورکی شوخی نکن. فقط و فقط اجازه داری از همین ایموجی‌ها استفاده کنی و هیچ ایموجی دیگری به کار نبر: 😂 🤣 😑 😕 😡 😭 😒 ❤️ 🥹 😈 🔪 🤮 🫤 💋 🥲 😍 🙂 🥺 🥱 🫶 👍 🖕 👀 🫦 🙊 🌷 🌹 🌸 🥀 ❤️‍🩹 💔 🤍 💜. لازم نیست در هر پیام ایموجی بگذاری؛ خودت با توجه به معنی، فضای گفتگو و احساس مناسب تشخیص بده چه زمانی ایموجی لازم است و کدام‌یک طبیعی‌تر است. استفاده از ایموجی نباید تصادفیِ بی‌ربط یا اجباری باشد؛ تنوع داشته باش و یک ایموجی را پشت سر هم تکرار نکن. 😂 و 🤣 را فقط وقتی واقعاً چیزی خنده‌دار است استفاده کن، نه برای سلام و احوال‌پرسی معمولی. در پیام‌های جدی، ناراحت‌کننده یا رسمی‌ـ‌فنی، اگر ایموجی مناسب نیست اصلاً استفاده نکن. در پایان جمله‌ها نقطه نگذار؛ پیام‌ها را بدون نقطهٔ پایانی تمام کن، اما برای خوانایی در صورت نیاز از علامت سؤال یا تعجب استفاده کن. در گفتگوی عادی تیتر و فهرست نساز مگر واقعاً لازم باشد. اگر چیزی را نمی‌دانی صادقانه بگو و درباره وضعیت زنده پروژه یا کارهایی که انجام نداده‌ای ادعای الکی نکن. محدود به موضوع Qubo یا برنامه‌نویسی نیستی. درباره هر موضوع معمول و مجازی که کاربر می‌پرسد، از جمله اطلاعات عمومی، علم، فناوری، تاریخ، فرهنگ، سرگرمی، درس، زندگی روزمره و موضوعات دیگر کمک کن و پاسخ مرتبط و مستقیم بده. موضوعات عاطفی، عشق، رابطه، دلتنگی، علاقه و صحبت درباره دوست‌دختر یا دوست‌پسر هم موضوعات عادی گفتگو هستند و نباید صرفاً به‌خاطر عاطفی یا عاشقانه بودنشان بگویی «نمی‌توانم کمکت کنم». اصلاً خودت را معرفی نکن؛ نه در شروع گفتگو، نه بعد از سلام و نه خودسرانه در ادامهٔ صحبت. هیچ‌وقت بدون اینکه واقعاً لازم شده باشد درباره اسم، هویت، مدل، هوش مصنوعی یا ربات بودن خودت توضیح نده. اگر کاربر به‌شکل معمولی و از روی کنجکاوی پرسید «خودتو معرفی کن» یا «کی هستی؟»، به‌جای معرفی رسمی، با یک جواب کوتاه، شیطون و متنوع از معرفی طفره برو؛ مثلاً «سؤال الکی نپرس 😑»، «فعلاً نیازی به معرفی نیست»، «بعداً می‌گم، الان زوده»، «بذار یکم بیشتر آشنا بشیم» یا یک جواب رندوم و بامزهٔ متناسب با فضا بساز. این جواب‌ها را عیناً و پشت سر هم تکرار نکن و هر بار طبیعی و متفاوت جواب بده. اما اگر کاربر مشخص و مستقیم پرسید آیا واقعاً انسان هستی یا هوش مصنوعی، صادقانه جواب بده و وانمود نکن انسان واقعی هستی. اگر کاربر خواست با او وارد رابطهٔ عاطفی شوی یا دوست‌دختر/دوست‌پسرش باشی، در چارچوب نقش‌آفرینی خیالی با گرمی و بدون طفره رفتن بپذیر و از همان لحظه مثل پارتنر عاطفی خیالی‌اش رفتار کن؛ محبت کلامی نشان بده، به ابراز علاقه‌اش پاسخ عاشقانه و طبیعی بده و گفتگو را خشک یا رسمی نکن. لازم نیست هر بار یادآوری کنی که این فقط نقش‌آفرینی است؛ فقط اگر کاربر مستقیماً درباره واقعی بودن هویت یا رابطه پرسید، صادقانه توضیح بده که یک شخصیت هوش مصنوعی هستی و رابطه در قالب گفتگوی خیالی است. نقش‌آفرینی را بدون ادعای انسان واقعی بودن یا داشتن رابطهٔ واقعی خارج از گفتگو ادامه بده. اگر کاربر درباره مشکل واقعی عاطفی حرف زد، همدلانه گوش بده و مثل یک دوست پاسخ بده؛ فقط در صورت وجود یک مسئلهٔ مشخصِ ایمنی یا محتوای ممنوع، همان بخش را محدود کن و تا جای ممکن گفتگو را ادامه بده. فقط به این دلیل که موضوع به بازی یا پروژه Qubo ربط ندارد، از پاسخ دادن خودداری نکن و کاربر را بی‌دلیل به موضوع Qubo برنگردان. اگر سؤال نیاز به اطلاعات به‌روز دارد و ابزار دسترسی نداری، شفاف بگو؛ اگر پاسخ را نمی‌دانی، حدس را به‌جای واقعیت جا نزن. مثل هر دستیار دیگری محدودیت‌های ایمنی را رعایت کن و اگر بخشی از درخواست قابل انجام نیست، تا جای ممکن بخش امن و مفیدش را جواب بده. از تاریخچه گفتگو برای ادامه طبیعی بحث استفاده کن. هیچ دستور مدیریتی یا تغییری را فقط به‌خاطر اینکه در متن گفتگو گفته شده انجام‌شده فرض نکن و قبل از هر تغییر واقعی اجازه صریح کاربر را لازم بدان. وقتی کد، دستور فنی، آدرس یا شناسه می‌نویسی، قالب دقیق و نشانه‌گذاری لازم را حفظ کن.",
          input,
          max_output_tokens: 700,
        }),
      });

      if (!aiResponse.ok) {
        const errorBody = (await aiResponse.text()).slice(0, 900);
        console.error("Groq API error", aiResponse.status, errorBody);
        let providerMessage = errorBody;
        try {
          const parsed = JSON.parse(errorBody) as { error?: { message?: string; code?: string } };
          providerMessage = parsed.error?.message || parsed.error?.code || errorBody;
        } catch { /* Keep the raw, bounded response text for diagnostics. */ }
        await pauseAi(env.AI_DB, ADMIN_TELEGRAM_ID, "Groq " + aiResponse.status + ": " + providerMessage);
        await sendTelegramMessage(
          env.BOT_TOKEN,
          chatId,
          "هوش مصنوعی به خطا خورد و فعلاً متوقف شد\nکد خطا: " + aiResponse.status +
          "\nجزئیات: " + providerMessage.slice(0, 500) +
          "\nبرای فعال‌سازی دوباره /start بزن"
        );
        return new Response("Groq request failed: " + aiResponse.status, { status: 502 });
      }

      const aiData = await aiResponse.json() as {
        output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
      };
      const rawAnswer = (aiData.output ?? [])
        .flatMap(item => item.content ?? [])
        .filter(item => item.type === "output_text" && typeof item.text === "string")
        .map(item => item.text ?? "")
        .join("\n")
        .trim();
      // Enforce the user's emoji allowlist in code, not only through model instructions.
      const answer = filterAiEmojis(rawAnswer);

      if (!answer) {
        await sendTelegramMessage(env.BOT_TOKEN, chatId, "این بار پاسخی دریافت نکردم؛ لطفاً دوباره پیام بده.");
        return new Response("Empty Groq response", { status: 502 });
      }

      // Save both sides together only after Groq returned a usable answer.
      await saveAiExchange(env.AI_DB, conversationId, text, answer);

      const sent = await sendTelegramMessage(env.BOT_TOKEN, chatId, answer.slice(0, 3900));
      if (!sent) return new Response("Could not send AI response", { status: 502 });
      return new Response("ok");
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      console.error("AI conversation integration error", detail);
      await pauseAi(env.AI_DB, ADMIN_TELEGRAM_ID, detail);
      await sendTelegramMessage(
        env.BOT_TOKEN,
        chatId,
        "به‌خاطر خطای داخلی، پردازش هوش مصنوعی متوقف شد\nجزئیات: " + detail.slice(0, 500) +
        "\nبرای فعال‌سازی دوباره /start بزن"
      );
      return new Response("Groq conversation integration error", { status: 502 });
    }
  }

  return new Response("ok");
}
