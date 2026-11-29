import { supportedDocumentMimeTypes, type SupportedDocumentMimeType } from "@/lib/image-validation";

const apiBase = "https://api.telegram.org";
const requestTimeoutMs = 20_000;

/**
 * Bot token yalnız yerel .env içinde tutulur ve hiçbir zaman log'a, hata mesajına
 * veya istek URL'sinin dışarı verilen hâline yazılmaz.
 */
function botToken() {
  const token = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN yapılandırılmadı.");
  return token;
}

export type TelegramPhotoSize = { file_id: string; file_size?: number; width?: number; height?: number };
export type TelegramDocument = { file_id: string; file_size?: number; mime_type?: string };
export type TelegramUpdate = {
  update_id: number;
  message?: {
    message_id: number;
    from?: { id: number };
    chat?: { id: number };
    photo?: TelegramPhotoSize[];
    document?: TelegramDocument;
    text?: string;
  };
};

async function callTelegram<T>(method: string, payload?: Record<string, unknown>): Promise<T> {
  const response = await fetch(`${apiBase}/bot${botToken()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload ?? {}),
    signal: AbortSignal.timeout(requestTimeoutMs),
  });
  const payloadJson = (await response.json().catch(() => ({}))) as { ok?: boolean; result?: T; description?: string };
  // Hata metnine URL yazılmaz; URL token içerir.
  if (!response.ok || payloadJson.ok !== true) {
    throw new Error(`Telegram ${method} başarısız (${response.status}): ${payloadJson.description ?? "bilinmeyen hata"}`);
  }
  return payloadJson.result as T;
}

export function getUpdates(offset: number, limit = 10) {
  return callTelegram<TelegramUpdate[]>("getUpdates", { offset, limit, timeout: 0, allowed_updates: ["message"] });
}

export async function getFilePath(fileId: string) {
  const file = await callTelegram<{ file_path?: string; file_size?: number }>("getFile", { file_id: fileId });
  if (!file.file_path) throw new Error("Telegram dosya yolu döndürmedi.");
  return file;
}

export async function downloadFile(filePath: string) {
  const response = await fetch(`${apiBase}/file/bot${botToken()}/${filePath}`, { signal: AbortSignal.timeout(requestTimeoutMs) });
  if (!response.ok) throw new Error(`Telegram dosya indirme başarısız (${response.status}).`);
  return Buffer.from(await response.arrayBuffer());
}

export function sendMessage(chatId: string, text: string) {
  return callTelegram<{ message_id: number }>("sendMessage", { chat_id: chatId, text, disable_web_page_preview: true });
}

/**
 * Telegram fotoğrafı yeniden kodlayıp sıkıştırır; en büyük boyut seçilir.
 * `document` dalı sıkıştırmasızdır ve küçük puntolu irsaliyelerde tercih edilir;
 * PDF de bu daldan gelir.
 */
export function pickAttachment(update: TelegramUpdate): { fileId: string; mimeType: SupportedDocumentMimeType; compressed: boolean } | null {
  const message = update.message;
  if (!message) return null;
  const mime = message.document?.mime_type;
  if (message.document && mime && (supportedDocumentMimeTypes as readonly string[]).includes(mime)) {
    return { fileId: message.document.file_id, mimeType: mime as SupportedDocumentMimeType, compressed: false };
  }
  if (message.photo?.length) {
    const largest = message.photo.reduce((best, current) => ((current.file_size ?? 0) >= (best.file_size ?? 0) ? current : best));
    return { fileId: largest.file_id, mimeType: "image/jpeg", compressed: true };
  }
  return null;
}
