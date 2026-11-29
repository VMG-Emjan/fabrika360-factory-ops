import { z } from "zod";
import { isIntegrationAuthorized } from "@/lib/integration-auth";
import { processTelegramDocument } from "@/lib/telegram-intake-service";

const schema = z.object({
  dataBase64: z.string().min(1),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
  telegramUserId: z.union([z.string(), z.number()]).transform(String),
  telegramChatId: z.union([z.string(), z.number()]).transform(String),
  updateId: z.union([z.string(), z.number()]).transform(String),
  messageId: z.union([z.string(), z.number()]).transform(String).optional(),
});

/**
 * Belgeyi doğrudan gövdeyle alan giriş kapısı. Polling akışı `telegram/poll`
 * üzerinden aynı servisi çağırır; bu rota tekil yeniden işleme ve test içindir.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!isIntegrationAuthorized(request, raw)) return Response.json({ error: "Yetkisiz entegrasyon isteği." }, { status: 401 });
  if (process.env.TELEGRAM_LIVE_ENABLED !== "true") {
    return Response.json({ error: "Telegram kanalı kapalı (TELEGRAM_LIVE_ENABLED=false)." }, { status: 503 });
  }
  let input: z.infer<typeof schema>;
  try {
    input = schema.parse(JSON.parse(raw));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Geçersiz istek gövdesi." }, { status: 422 });
  }
  const outcome = await processTelegramDocument({
    buffer: Buffer.from(input.dataBase64, "base64"),
    mimeType: input.mimeType,
    telegramUserId: input.telegramUserId,
    telegramChatId: input.telegramChatId,
    updateId: input.updateId,
    messageId: input.messageId,
  });
  return Response.json(outcome.body, { status: outcome.status });
}
