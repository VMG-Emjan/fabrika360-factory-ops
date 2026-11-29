import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { documentExtension, hasValidDocumentSignature, type SupportedDocumentMimeType } from "@/lib/image-validation";
import { runVisionForReceipt, VisionRunError } from "@/lib/vision-run";
import { buildFailureSummary, buildIntakeSummary, maskTelegramId, telegramCorrelationId } from "@/lib/telegram-intake";

export const telegramWorkflowName = "Fabrika360 — 04 Telegram İrsaliye Girişi";
const maxBytes = 8 * 1024 * 1024;

export type TelegramIntakeInput = {
  buffer: Buffer;
  mimeType: SupportedDocumentMimeType;
  telegramUserId: string;
  telegramChatId: string;
  updateId: string;
  messageId?: string;
};

export type TelegramIntakeOutcome = { status: number; body: Record<string, unknown>; summary?: string };

function isUniqueViolation(error: unknown) {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}

/**
 * Telegram'dan gelen belgeyi mal kabul kaydına çevirir ve Vision zincirini çalıştırır.
 * Kayıt `VISION_REVIEW` durumunda bırakılır; onay ve stok işleme arayüzde yapılır.
 *
 * Kanıt kuralı: Vision doğrulanmadan hiçbir başarı kaydı yazılmaz. Vision patlarsa
 * kayıt korunur, insan kontrolü işaretlenir ve açık hata döndürülür.
 */
export async function processTelegramDocument(input: TelegramIntakeInput): Promise<TelegramIntakeOutcome> {
  const allowedUserId = (process.env.TELEGRAM_ALLOWED_USER_ID || "").trim();
  const allowedChatId = (process.env.TELEGRAM_ALLOWED_CHAT_ID || "").trim();
  if (!allowedUserId || !allowedChatId) {
    return { status: 503, body: { error: "Telegram allowlist yapılandırılmadan giriş kabul edilmez." } };
  }
  if (input.telegramUserId !== allowedUserId || input.telegramChatId !== allowedChatId) {
    await prisma.auditEvent.create({
      data: {
        entity: "GOODS_RECEIPT",
        entityId: "-",
        action: "TELEGRAM_REJECTED",
        source: "TELEGRAM",
        detailJson: JSON.stringify({ reason: "ALLOWLIST_MISMATCH", user: maskTelegramId(input.telegramUserId), chat: maskTelegramId(input.telegramChatId), updateId: input.updateId }),
      },
    });
    return { status: 403, body: { error: "Bu Telegram hesabı belge göndermeye yetkili değil." } };
  }

  // Replay koruması: unique kısıt sayesinde atomiktir; aynı update ikinci kez veriyi değiştiremez.
  const correlationId = telegramCorrelationId(input.telegramChatId, input.updateId);
  try {
    await prisma.integrationExecution.create({
      data: {
        correlationId,
        workflowName: telegramWorkflowName,
        provider: "TELEGRAM_BOT_API",
        outcome: "RUNNING",
        detailJson: JSON.stringify({ user: maskTelegramId(input.telegramUserId), chat: maskTelegramId(input.telegramChatId), updateId: input.updateId, messageId: input.messageId ?? null }),
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { status: 200, body: { ok: true, duplicate: true, correlationId } };
    throw error;
  }

  if (!input.buffer.length || input.buffer.length > maxBytes) {
    await prisma.integrationExecution.update({ where: { correlationId }, data: { outcome: "FAILED", finishedAt: new Date(), detailJson: JSON.stringify({ error: "SIZE", bytes: input.buffer.length }) } });
    return { status: 413, body: { error: "Dosya boş veya 8 MB sınırını aşıyor." } };
  }
  if (!hasValidDocumentSignature(input.buffer, input.mimeType)) {
    await prisma.integrationExecution.update({ where: { correlationId }, data: { outcome: "FAILED", finishedAt: new Date(), detailJson: JSON.stringify({ error: "SIGNATURE" }) } });
    return { status: 415, body: { error: "Dosya içeriği bozuk veya MIME türüyle eşleşmiyor." } };
  }

  const count = await prisma.goodsReceipt.count();
  const code = `MK-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`;
  const extension = documentExtension(input.mimeType);
  const directory = path.join(process.cwd(), "storage", "receipts");
  await mkdir(directory, { recursive: true });
  const filePath = path.join(directory, `${code}.${extension}`);
  await writeFile(filePath, input.buffer);
  const receipt = await prisma.goodsReceipt.create({ data: { code, status: "DRAFT", documentPath: filePath, needsHumanReview: true } });
  await prisma.auditEvent.create({
    data: {
      entity: "GOODS_RECEIPT",
      entityId: receipt.id,
      action: "DOCUMENT_RECEIVED",
      source: "TELEGRAM",
      detailJson: JSON.stringify({ user: maskTelegramId(input.telegramUserId), chat: maskTelegramId(input.telegramChatId), updateId: input.updateId, messageId: input.messageId ?? null, mimeType: input.mimeType, size: input.buffer.length, correlationId }),
    },
  });

  try {
    const vision = await runVisionForReceipt(receipt.id);
    await prisma.integrationExecution.update({
      where: { correlationId },
      data: { outcome: "SUCCESS", n8nExecutionId: vision.executionId, finishedAt: new Date(), detailJson: JSON.stringify({ receiptCode: code, model: vision.model, visionSource: vision.source, needsHumanReview: vision.extraction.needsHumanReview }) },
    });
    const summary = buildIntakeSummary(code, vision.extraction);
    return {
      status: 200,
      summary,
      body: {
        ok: true,
        receiptId: receipt.id,
        receiptCode: code,
        summary,
        extraction: vision.extraction,
        needsHumanReview: vision.extraction.needsHumanReview,
        warnings: vision.extraction.warnings,
        model: vision.model,
        visionSource: vision.source,
        executionId: vision.executionId,
        correlationId,
      },
    };
  } catch (error) {
    const message = error instanceof VisionRunError ? error.message : error instanceof Error ? error.message : "Vision işlemi başarısız.";
    await prisma.integrationExecution.update({ where: { correlationId }, data: { outcome: "FAILED", finishedAt: new Date(), detailJson: JSON.stringify({ receiptCode: code, error: message }) } });
    const summary = buildFailureSummary(code, message);
    return { status: 422, summary, body: { ok: false, receiptId: receipt.id, receiptCode: code, error: message, summary, correlationId } };
  }
}
