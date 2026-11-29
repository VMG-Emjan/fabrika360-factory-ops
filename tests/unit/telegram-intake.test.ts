import { describe, expect, it } from "vitest";
import { buildFailureSummary, buildIntakeSummary, maskTelegramId, telegramCorrelationId } from "@/lib/telegram-intake";
import type { GoodsReceiptExtraction } from "@/lib/vision-schema";

const tamExtraction: GoodsReceiptExtraction = {
  supplierName: "Anadolu Un",
  documentNumber: "IRS-2026-0815",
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

describe("Telegram kimlik maskeleme", () => {
  it("sayısal kimliği açık bırakmaz", () => {
    const masked = maskTelegramId(123456789);
    expect(masked).toBe("tg:***6789");
    expect(masked).not.toContain("123456789");
  });

  it("kısa kimliği tamamen gizler", () => {
    expect(maskTelegramId("12")).toBe("tg:***");
  });
});

describe("replay anahtarı", () => {
  it("aynı chat + update için kararlıdır", () => {
    expect(telegramCorrelationId(999, 4242)).toBe(telegramCorrelationId("999", "4242"));
  });

  it("farklı sohbetlerdeki aynı update numarası çakışmaz", () => {
    expect(telegramCorrelationId(1, 5)).not.toBe(telegramCorrelationId(2, 5));
  });

  it("chat kimliğini açık metin olarak taşımaz", () => {
    expect(telegramCorrelationId(444555666, 9001)).not.toContain("444555666");
    expect(telegramCorrelationId(444555666, 9001)).toContain(":9001");
  });
});

describe("bot özeti", () => {
  it("okunan alanları Türkçe biçimde yazar", () => {
    const summary = buildIntakeSummary("MK-2026-0005", tamExtraction);
    expect(summary).toContain("MK-2026-0005 alındı.");
    expect(summary).toContain("Tedarikçi: Anadolu Un");
    expect(summary).toContain("Belge: IRS-2026-0815 / 07.08.2026");
    expect(summary).toContain("7 kg");
    expect(summary).toContain("18,5 TL");
    expect(summary).toContain("Depo önerisi: Depo 1");
    expect(summary).toContain("onay arayüzden yapılır");
  });

  it("okunamayan alanı uyarı işaretiyle gösterir", () => {
    const summary = buildIntakeSummary("MK-2026-0006", { ...tamExtraction, unitCost: null, needsHumanReview: true });
    expect(summary).toContain("Birim: — TL ⚠");
    expect(summary).toContain("İNSAN KONTROLÜ GEREKLİ");
  });

  it("Vision uyarılarını listeler", () => {
    const summary = buildIntakeSummary("MK-2026-0007", { ...tamExtraction, warnings: ["Miktar alanı bulanık"], needsHumanReview: true });
    expect(summary).toContain("Uyarılar:");
    expect(summary).toContain("• Miktar alanı bulanık");
  });

  it("başarısız okumada sessiz kalmaz", () => {
    const summary = buildFailureSummary("MK-2026-0008", "Gemini boş yanıt verdi.");
    expect(summary).toContain("MK-2026-0008 kaydedildi ancak belge okunamadı.");
    expect(summary).toContain("Gemini boş yanıt verdi.");
    expect(summary).toContain("insan kontrolü");
  });
});
