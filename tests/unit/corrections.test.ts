import { describe, expect, it } from "vitest";
import { correctionProposalSchema, parseExactCorrection, parseSimpleTurkishCorrection } from "@/lib/corrections";

describe("kesin WhatsApp düzeltme parser'ı", () => {
  it("tek alanı ve Türkçe ondalık değeri ayrıştırır", () => {
    expect(parseExactCorrection("DÜZELT birim_fiyat=18,50")).toEqual([
      { field: "unitCost", newValue: 18.5 },
    ]);
  });

  it("birden fazla izinli alanı aynı mesajdan çıkarır", () => {
    expect(parseExactCorrection("DÜZELT miktar=7 kg; depo=Depo 2")).toEqual([
      { field: "quantity", newValue: 7 },
      { field: "warehouse", newValue: "Depo 2" },
    ]);
  });

  it("izin listesi dışındaki alanı reddeder", () => {
    expect(() => parseExactCorrection("DÜZELT status=STOCK_POSTED")).toThrow("İzin verilmeyen alan");
  });

  it("sıfır miktarı reddeder", () => {
    expect(() => parseExactCorrection("DÜZELT miktar=0 kg")).toThrow("Sayısal değer geçersiz");
  });
});

describe("doğal Türkçe düzeltme ön parser'ı", () => {
  it("eski ve yeni miktarı güvenli biçimde taşır", () => {
    expect(parseSimpleTurkishCorrection("5 kg yerine 7 kg yaz.")).toEqual([
      { field: "quantity", oldValue: 5, newValue: 7 },
    ]);
  });

  it("belirsiz Y ifadesinde tahmin yürütmez", () => {
    expect(parseSimpleTurkishCorrection("Y'yi bununla değiştir.")).toBeNull();
  });

  it("belirsiz model yanıtında değişiklik olmadan açıklama sorusuna izin verir", () => {
    expect(correctionProposalSchema.safeParse({
      receiptCode: "MK-2026-0001",
      expectedVersion: 1,
      changes: [],
      ambiguous: true,
      clarificationQuestion: "Hangi alanı değiştirmek istiyorsunuz?",
    }).success).toBe(true);
  });
});
