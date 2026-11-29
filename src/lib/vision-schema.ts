import { z } from "zod";

export const goodsReceiptExtractionSchema = z.object({
  supplierName: z.string().trim().min(1).nullable(),
  documentNumber: z.string().trim().min(1).nullable(),
  documentDate: z.string().nullable(),
  materialName: z.string().trim().min(1).nullable(),
  quantity: z.number().positive().nullable(),
  unit: z.enum(["kg", "adet", "litre"]).nullable(),
  unitCost: z.number().nonnegative().nullable(),
  totalCost: z.number().nonnegative().nullable(),
  currency: z.literal("TRY").nullable(),
  suggestedWarehouse: z.string().trim().min(1).nullable(),
  warnings: z.array(z.string()),
  needsHumanReview: z.boolean(),
});

export type GoodsReceiptExtraction = z.infer<typeof goodsReceiptExtractionSchema>;

export function normalizeDocumentDate(value: string | null) {
  if (!value) return null;
  const trimmed = value.trim();
  const turkish = trimmed.match(/^(\d{2})[./-](\d{2})[./-](\d{4})$/);
  const iso = turkish ? `${turkish[3]}-${turkish[2]}-${turkish[1]}` : trimmed;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || Number.isNaN(new Date(`${iso}T00:00:00Z`).getTime())) {
    throw new Error("Belge tarihi geçerli bir tarih değil.");
  }
  return iso;
}

export const visionPrompt = `Bu görsel bir Türkçe mal kabul irsaliyesi, fatura veya hammadde teslim belgesidir.
Belgeden yalnızca doğrulayabildiğin alanları çıkar. Okuyamadığın alanlarda null kullan.
Miktarı ve para değerlerini sayı olarak döndür. Birimi kg, adet veya litre ile sınırla.
Belge tarihini mutlaka YYYY-MM-DD biçiminde döndür.
Tahmin yürütme; belirsiz alanları warnings listesine ekle ve needsHumanReview=true yap.
Çıktı yalnızca verilen JSON şemasına uygun olsun.`;
