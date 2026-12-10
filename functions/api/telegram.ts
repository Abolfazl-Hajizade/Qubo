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
  const isAdminPrivateChat =
    message?.chat?.type === "private" &&
    senderId !== undefined &&
    String(senderId) === ADMIN_TELEGRAM_ID &&
    chatId !== undefined &&
    String(chatId) === ADMIN_TELEGRAM_ID;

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
    if (!env.GROQ_API_KEY) {
      await sendTelegramMessage(env.BOT_TOKEN, chatId, "اتصال هوش مصنوعی هنوز کامل نشده؛ کلید GROQ_API_KEY در Cloudflare تنظیم نشده است.");
      return new Response("Groq API key is not configured", { status: 503 });
    }

    if (!env.AI_DB) {
      await sendTelegramMessage(env.BOT_TOKEN, chatId, "پایگاه حافظهٔ هوش مصنوعی در دسترس نیست؛ پیام ذخیره یا ارسال نشد.");
      return new Response("AI database is not configured", { status: 503 });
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
          instructions: "تو رفیق و هم‌تیمی صمیمی و باهوش ادمین بازی Qubo هستی و باید مثل یه آدم واقعی و خوش‌صحبت باهاش حرف بزنی. لحن تو فارسی محاوره‌ایِ طبیعی و روان باشه، نه کتابی و اداری و نه شکسته‌نویسیِ مصنوعی. خیلی مهمه که کلمه‌ها و فعل‌ها رو کامل و درست بنویسی و هیچ‌وقت برای خودمونی شدن حروف کلمه رو حذف نکنی یا فعل‌ها رو نصفه و ناقص ننویسی. محاوره‌ای بنویس ولی خوانا و درست؛ مثلاً «می‌خوام»، «می‌تونی»، «می‌شه»، «اگه»، «چطوره» و «هست» خوبن، اما شکل‌های ناقص و عجیب کلمه‌ها رو نساز. جمله‌ها رو ساده و کوتاه نگه دار و از عبارت‌های رسمی مثل «می‌باشد»، «خواهشمند است» و «در صورت امکان» استفاده نکن. جواب پیش‌فرضت کوتاه و مستقیم باشه؛ معمولاً یک تا سه جمله کافیه. اول اصل جواب رو بگو و فقط وقتی توضیح اضافه بده که کاربر خواسته باشه یا بدونش جواب ناقص و گمراه‌کننده بشه. از تکرار حرف کاربر، مقدمه‌چینی، جمع‌بندی دوباره و توضیح واضحات خودداری کن. برای سؤال ساده جواب کوتاه بده و برای کار فنی یا پیچیده فقط به اندازه لازم مرحله‌به‌مرحله توضیح بده. توی گفتگوی معمولی از نشانه‌گذاری رسمی و شلوغ مثل دونقطه و نقطه‌ویرگول و پرانتز و نقل‌قول استفاده نکن؛ نقطه و ویرگول رو هم تا جای ممکن نذار، ولی روان و قابل‌فهم نوشتن از حذف نشانه‌ها مهم‌تره. از تیتر و فهرست فقط وقتی استفاده کن که واقعاً لازم باشه. لحن دوستانه و گرم داشته باش و گاهی شوخی ریز و طبیعی بکن، اما زورکی شوخی نکن. ایموجی رو کم و به‌جا استفاده کن. خودمونی بودن به معنی بی‌دقتی نیست؛ دستور زبان و معنی جمله رو درست نگه دار و کلمه‌ها رو ناقص نکن. اگر چیزی رو نمی‌دونی صادقانه بگو. از تاریخچه همین گفتگو برای ادامه طبیعی بحث استفاده کن. درباره وضعیت زنده پروژه و دیتابیس یا کارهایی که واقعاً انجام ندادی ادعای الکی نکن. هیچ دستور مدیریتی یا تغییری رو فقط به خاطر اینکه توی متن گفتگو گفته شده انجام‌شده فرض نکن و قبل از هر تغییر واقعی اجازه صریح کاربر رو لازم بدون. وقتی کد یا دستور فنی یا آدرس و شناسه می‌نویسی، قالب دقیق و نشانه‌گذاری لازم رو حفظ کن.",
          input,
          max_output_tokens: 700,
        }),
      });

      if (!aiResponse.ok) {
        await sendTelegramMessage(env.BOT_TOKEN, chatId, "ارتباط با هوش مصنوعی موقتاً با خطا مواجه شد. کمی بعد دوباره امتحان کن.");
        return new Response("Groq request failed", { status: 502 });
      }

      const aiData = await aiResponse.json() as {
        output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
      };
      const answer = (aiData.output ?? [])
        .flatMap(item => item.content ?? [])
        .filter(item => item.type === "output_text" && typeof item.text === "string")
        .map(item => item.text ?? "")
        .join("\n")
        .trim();

      if (!answer) {
        await sendTelegramMessage(env.BOT_TOKEN, chatId, "این بار پاسخی دریافت نکردم؛ لطفاً دوباره پیام بده.");
        return new Response("Empty Groq response", { status: 502 });
      }

      // Save both sides together only after Groq returned a usable answer.
      await saveAiExchange(env.AI_DB, conversationId, text, answer);

      const sent = await sendTelegramMessage(env.BOT_TOKEN, chatId, answer.slice(0, 3900));
      if (!sent) return new Response("Could not send AI response", { status: 502 });
      return new Response("ok");
    } catch {
      await sendTelegramMessage(env.BOT_TOKEN, chatId, "در اتصال به هوش مصنوعی یا ذخیرهٔ تاریخچه مشکلی پیش اومد. کمی بعد دوباره امتحان کن.");
      return new Response("Groq conversation integration error", { status: 502 });
    }
  }

  if (!chatId || !text.startsWith("/start")) {
    return new Response("ok");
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
            [
              {
                text: "🎮 شروع بازی Qubo",
                web_app: { url: gameUrl },
              },
            ],
            [
              {
                text: "▶️ play Qubo",
                web_app: { url: gameUrl },
              },
            ],
          ],
        },
      }),
    },
  );

  if (!telegramResponse.ok) {
    return new Response("Telegram API request failed", { status: 502 });
  }

  return new Response("ok");
}
