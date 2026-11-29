import { maskPhone, sha256 } from "@/lib/security";
import type { GoodsReceiptExtraction } from "@/lib/vision-schema";

/** Telegram sayısal kimlikleri kişisel veridir; yalnız maskeli hâlde loglanır ve raporlanır. */
export function maskTelegramId(value: string | number) {
  return `tg:${maskPhone(String(value))}`;
}

/**
 * Aynı update ikinci kez geldiğinde çakışacak benzersiz anahtar.
 * `chat_id` kişisel veridir ve veritabanı sütununda açık metin tutulmaz; hash'lenir.
 * Hash sabit olduğu için benzersizlik ve replay koruması korunur.
 */
export function telegramCorrelationId(chatId: string | number, updateId: string | number) {
  return `telegram:${sha256(String(chatId)).slice(0, 16)}:${updateId}`;
}

function formatNumber(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value);
}

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : value;
}

function mark(value: unknown) {
  return value === null || value === undefined ? " ⚠" : "";
}

/** Bota geri yazılacak insan-okur özet. Emin olunamayan alanlar ⚠ ile işaretlenir. */
export function buildIntakeSummary(code: string, extraction: GoodsReceiptExtraction) {
  const lines = [
    `${code} alındı.`,
    "",
    `Tedarikçi: ${extraction.supplierName ?? "—"}${mark(extraction.supplierName)}`,
    `Belge: ${extraction.documentNumber ?? "—"}${mark(extraction.documentNumber)} / ${formatDate(extraction.documentDate)}${mark(extraction.documentDate)}`,
    `Hammadde: ${extraction.materialName ?? "—"}${mark(extraction.materialName)} — ${formatNumber(extraction.quantity)} ${extraction.unit ?? ""}${mark(extraction.quantity)}`,
    `Birim: ${formatNumber(extraction.unitCost)} TL${mark(extraction.unitCost)}   Toplam: ${formatNumber(extraction.totalCost)} TL${mark(extraction.totalCost)}`,
    `Depo önerisi: ${extraction.suggestedWarehouse ?? "—"}${mark(extraction.suggestedWarehouse)}`,
  ];
  if (extraction.warnings.length) {
    lines.push("", "Uyarılar:");
    for (const warning of extraction.warnings) lines.push(`• ${warning}`);
  }
  lines.push("", extraction.needsHumanReview ? "Durum: İNSAN KONTROLÜ GEREKLİ — arayüzden doğrulayın." : "Durum: incelemede — onay arayüzden yapılır.");
  return lines.join("\n");
}

/** Vision başarısız olduğunda da bot sessiz kalmaz. */
export function buildFailureSummary(code: string | null, message: string) {
  const head = code ? `${code} kaydedildi ancak belge okunamadı.` : "Belge işlenemedi.";
  return [head, "", `Hata: ${message}`, "", "Kayıt insan kontrolü gerektiriyor; arayüzden manuel doldurun."].join("\n");
}
