import { prisma } from "@/lib/prisma";
import { isIntegrationAuthorized } from "@/lib/integration-auth";
import { downloadFile, getFilePath, getUpdates, pickAttachment, sendMessage, type TelegramUpdate } from "@/lib/telegram-api";
import { readOffset, writeOffset } from "@/lib/telegram-offset";
import { maskTelegramId } from "@/lib/telegram-intake";
import { processTelegramDocument } from "@/lib/telegram-intake-service";

const maxUpdatesPerRun = 5;

type PollEntry = { updateId: number; result: string; receiptCode?: string; error?: string };

/**
 * n8n Schedule Trigger bu rotayı çağırır. Uygulama Telegram'ı yoklar, izinli
 * hesabın gönderdiği belgeleri işler ve sonucu bota geri yazar.
 *
 * Bot token yalnız burada, yerel .env içinde kullanılır; n8n workflow'una girmez.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!isIntegrationAuthorized(request, raw)) return Response.json({ error: "Yetkisiz entegrasyon isteği." }, { status: 401 });
  if (process.env.TELEGRAM_LIVE_ENABLED !== "true") {
    return Response.json({ error: "Telegram kanalı kapalı (TELEGRAM_LIVE_ENABLED=false)." }, { status: 503 });
  }
  const allowedUserId = (process.env.TELEGRAM_ALLOWED_USER_ID || "").trim();
  const allowedChatId = (process.env.TELEGRAM_ALLOWED_CHAT_ID || "").trim();
  if (!allowedUserId || !allowedChatId) {
    return Response.json({ error: "Telegram allowlist yapılandırılmadan yoklama yapılmaz." }, { status: 503 });
  }

  let updates: TelegramUpdate[];
  const offset = await readOffset();
  try {
    updates = await getUpdates(offset, maxUpdatesPerRun);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Telegram yoklaması başarısız." }, { status: 502 });
  }
  if (!updates.length) return Response.json({ ok: true, polled: 0, offset, processed: [] });

  const entries: PollEntry[] = [];
  let highestUpdateId = offset - 1;

  for (const update of updates) {
    highestUpdateId = Math.max(highestUpdateId, update.update_id);
    const fromId = String(update.message?.from?.id ?? "");
    const chatId = String(update.message?.chat?.id ?? "");

    if (fromId !== allowedUserId || chatId !== allowedChatId) {
      await prisma.auditEvent.create({
        data: {
          entity: "GOODS_RECEIPT",
          entityId: "-",
          action: "TELEGRAM_REJECTED",
          source: "TELEGRAM",
          detailJson: JSON.stringify({ reason: "ALLOWLIST_MISMATCH", user: maskTelegramId(fromId || "0"), chat: maskTelegramId(chatId || "0"), updateId: update.update_id }),
        },
      });
      entries.push({ updateId: update.update_id, result: "REJECTED_ALLOWLIST" });
      continue;
    }

    const attachment = pickAttachment(update);
    if (!attachment) {
      await sendMessage(chatId, "İrsaliye bekliyorum. Fotoğraf gönderebilirsiniz; daha net okunması için PDF veya sıkıştırmasız görseli 'dosya olarak' göndermeniz daha iyi sonuç verir.").catch(() => undefined);
      entries.push({ updateId: update.update_id, result: "NO_IMAGE" });
      continue;
    }

    try {
      const file = await getFilePath(attachment.fileId);
      const buffer = await downloadFile(file.file_path as string);
      const outcome = await processTelegramDocument({
        buffer,
        mimeType: attachment.mimeType,
        telegramUserId: fromId,
        telegramChatId: chatId,
        updateId: String(update.update_id),
        messageId: String(update.message?.message_id ?? ""),
      });
      if (outcome.summary) await sendMessage(chatId, outcome.summary).catch(() => undefined);
      else if (outcome.status !== 200) await sendMessage(chatId, `Belge işlenemedi: ${String(outcome.body.error ?? "bilinmeyen hata")}`).catch(() => undefined);
      entries.push({
        updateId: update.update_id,
        result: outcome.status === 200 ? (outcome.body.duplicate ? "DUPLICATE" : "PROCESSED") : "FAILED",
        receiptCode: outcome.body.receiptCode as string | undefined,
        error: outcome.body.error as string | undefined,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Belge indirilemedi.";
      await sendMessage(chatId, `Belge alınamadı: ${message}`).catch(() => undefined);
      entries.push({ updateId: update.update_id, result: "FAILED", error: message });
    }
  }

  const nextOffset = highestUpdateId + 1;
  await writeOffset(nextOffset);
  return Response.json({ ok: true, polled: updates.length, offset: nextOffset, processed: entries });
}
