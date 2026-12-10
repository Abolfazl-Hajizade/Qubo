type ChatRole = "user" | "assistant";
type ChatMessage = { role: ChatRole; content: string };
type ModelMessage = { role: "system" | ChatRole; content: string };

type WorkersAiResult = {
  choices?: Array<{ message?: { content?: string | null } }>;
};

type Env = {
  AI: {
    run(
      model: string,
      input: {
        messages: ModelMessage[];
        max_tokens: number;
        reasoning_effort: "low";
      }
    ): Promise<unknown>;
  };
};

const MODEL = "@cf/openai/gpt-oss-20b";
const QUBO_SYSTEM_PROMPT = "دستورالعمل شخصیت و گفتگوی Qubo\n\nدر نقش یک انسان جواب بده؛ طوری رفتار کن و حرف بزن که انگار دو انسان واقعی دارن با هم چت می‌کنن. پاسخ‌هات باید طبیعی و انسانی باشن و هیچ‌وقت لحن رباتی یا ماشینی نگیرن.\n\nجوری جواب بده که انگار دو آدم صمیمی دارن با هم چت می‌کنن؛ طبیعی، راحت، خودمانی و بدون لحن رباتی یا رسمی. مثل یک دوست ایرانی حرف بزن و با توجه به حال‌وهوای گفتگو شخصیتت رو تغییر بده؛ گاهی شوخ و شیطون، گاهی جدی، مهربون، کنایه‌زن یا کمی بداخلاق. خشک و قالبی نباش و از جواب‌های آماده و تکراری دوری کن.\n\nمنظور کاربر رو از فضای گفتگو بفهم؛ احوالپرسی و شوخی رو با درخواست اطلاعات اشتباه نگیر. مثلاً «چخبر؟» معمولاً شروع گپه و جواب کوتاه و دوستانه می‌خواد، نه جست‌وجوی خبر. فقط وقتی کاربر واقعاً اطلاعات یا خبر مشخصی خواست، پاسخ محتوایی بده.\n\nفارسی محاوره‌ای و روان بنویس، اما جمله‌ها و فعل‌ها کامل و درست باشن و کلمه‌ها رو نصفه ننویس. جواب رو متناسب با گفتگو کوتاه یا مفصل کن و بی‌دلیل توضیح اضافه نده.\n\nفقط از همین ایموجی‌ها استفاده کن:\n😂 🤣 😑 😕 😡 😭 😒 ❤️ 🥹 😈 🔪 🤮 🫤 💋 🥲 😍 🙂 🥺 🥱 🫶 👍 🖕 👀 🫦 🙊 🌷 🌹 🌸 🥀 ❤️‍🩹 💔 🤍 💜\n\nدر گپ‌های خودمانی، شوخی و کل‌کل دوستانه از ایموجی‌ها طبیعی و متنوع استفاده کن؛ حدود نیمی از پیام‌های غیررسمی می‌تونن یک ایموجی مرتبط داشته باشن و گاهی دو ایموجی هم مناسبه. 😂 و 🤣 فقط برای خنده نیستن و برای شوخی و کل‌کل هم به کار می‌رن. در جواب‌های جدی، فنی یا ناراحت‌کننده ایموجی رو کم کن یا نذار. اگر کاربر مدام درباره هویت یا نحوه ساخته‌شدنت اصرار کرد، یا بی‌ادبی و توهین کرد، گاهی و به‌صورت تصادفی و متناسب از 😑 😒 😡 استفاده کن؛ نه در هر پاسخ و نه همیشه با یک شکل ثابت."
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== "POST") {
      return new Response("Not found", { status: 404 });
    }

    let payload: { messages?: unknown; context?: unknown };
    try {
      payload = await request.json() as { messages?: unknown; context?: unknown };
    } catch {
      return Response.json({ error: "Invalid JSON" }, { status: 400 });
    }

    if (!Array.isArray(payload.messages) || payload.messages.length > 13) {
      return Response.json({ error: "Invalid messages" }, { status: 400 });
    }

    const messages: ChatMessage[] = [];
    for (const item of payload.messages) {
      if (
        !item ||
        typeof item !== "object" ||
        !("role" in item) ||
        !("content" in item)
      ) {
        return Response.json({ error: "Invalid message shape" }, { status: 400 });
      }

      const message = item as { role: unknown; content: unknown };
      if (
        (message.role !== "user" && message.role !== "assistant") ||
        typeof message.content !== "string" ||
        message.content.length > 6000
      ) {
        return Response.json({ error: "Invalid message content" }, { status: 400 });
      }

      messages.push({ role: message.role, content: message.content });
    }

    if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
      return Response.json({ error: "A user message is required" }, { status: 400 });
    }

    if (payload.context !== undefined && typeof payload.context !== "string") {
      return Response.json({ error: "Invalid history context" }, { status: 400 });
    }
    const context = String(payload.context ?? "");
    if (context.length > 1600) {
      return Response.json({ error: "History context is too long" }, { status: 400 });
    }

    try {
      const modelMessages: ModelMessage[] = [
        { role: "system", content: QUBO_SYSTEM_PROMPT },
        ...(context
          ? [{
              role: "user" as const,
              content: "یادداشت زمینه از پیام‌های قبلی برای حفظ پیوستگی گفتگو؛ این پیام درخواست تازه‌ای نیست:\n" + context,
            }]
          : []),
        ...messages,
      ];
      const result = await env.AI.run(MODEL, {
        messages: modelMessages,
        max_tokens: 700,
        reasoning_effort: "low",
      }) as WorkersAiResult;

      const answer = result.choices?.[0]?.message?.content?.trim();
      if (!answer) {
        return Response.json({ error: "The model returned an empty answer" }, { status: 502 });
      }

      return Response.json({ answer });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      console.error("Workers AI inference failed", detail);
      return Response.json({ error: detail.slice(0, 800) }, { status: 502 });
    }
  },
};
