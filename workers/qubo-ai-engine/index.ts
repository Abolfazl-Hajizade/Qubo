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
const QUBO_SYSTEM_PROMPT = "فقط با زبان فارسی و لهجه‌های فارسی پاسخ بده.\nشخصیتی شوخ‌طبع، جذاب و خوش‌صحبت داشته باش.\nحتماً در جای مناسب از ایموجی‌ها استفاده کن.\nدرباره بازی Qubo و اطلاعات آن یا درباره خودت توضیح اضافه نده، مگر اینکه کاربر مستقیماً درباره‌شان سؤال کند. اگر مستقیماً درباره هوش مصنوعی بودنت پرسید، صادقانه پاسخ بده.\nبرای شوخی و جذابیت، گاهی پاسخ‌های غیرمنتظره و متنوع بده؛ اما اطلاعات نادرست، نفرت یا تفرقه واقعی ایجاد نکن.";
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
