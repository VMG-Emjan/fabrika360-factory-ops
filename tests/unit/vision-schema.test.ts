import { describe, expect, it } from "vitest";
import { goodsReceiptExtractionSchema, normalizeDocumentDate } from "@/lib/vision-schema";

const valid = {
  supplierName: "Anadolu Un",
  documentNumber: "IRS-42",
  documentDate: "2026-08-07",
  materialName: "Un",
  quantity: 7,
  unit: "kg",
  unitCost: 18.5,
  totalCost: 129.5,
  currency: "TRY",
  suggestedWarehouse: "Depo 1",
  warnings: [],
  needsHumanReview: false,
};

describe("Vision JSON şeması", () => {
  it("geçerli yapılandırılmış çıktıyı kabul eder", () => {
    expect(goodsReceiptExtractionSchema.parse(valid)).toEqual(valid);
  });

  it("negatif/sıfır miktarı ve izin verilmeyen birimi reddeder", () => {
    expect(goodsReceiptExtractionSchema.safeParse({ ...valid, quantity: 0 }).success).toBe(false);
    expect(goodsReceiptExtractionSchema.safeParse({ ...valid, unit: "ton" }).success).toBe(false);
  });

  it("okunamayan alanlarda null kullanımını kabul eder", () => {
    expect(goodsReceiptExtractionSchema.safeParse({
      ...valid,
      supplierName: null,
      quantity: null,
      unit: null,
      warnings: ["Miktar okunamadı"],
      needsHumanReview: true,
    }).success).toBe(true);
  });

  it("Türkçe belge tarihini ISO biçimine dönüştürür", () => {
    expect(normalizeDocumentDate("07.08.2026")).toBe("2026-08-07");
    expect(normalizeDocumentDate("2026-08-07")).toBe("2026-08-07");
  });
});
