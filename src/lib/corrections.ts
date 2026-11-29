import { z } from "zod";

export const correctionFieldSchema = z.enum([
  "supplierName",
  "documentNumber",
  "documentDate",
  "materialName",
  "quantity",
  "unit",
  "warehouse",
  "unitCost",
]);

export type CorrectionField = z.infer<typeof correctionFieldSchema>;

export type CorrectionChange = {
  field: CorrectionField;
  oldValue: string | number | null;
  newValue: string | number | null;
};

export const correctionProposalSchema = z.object({
  receiptCode: z.string().min(1),
  expectedVersion: z.number().int().positive(),
  changes: z.array(z.object({
    field: correctionFieldSchema,
    oldValue: z.union([z.string(), z.number(), z.null()]),
    newValue: z.union([z.string(), z.number(), z.null()]),
  })).max(8),
  ambiguous: z.boolean(),
  clarificationQuestion: z.string().nullable(),
}).superRefine((proposal, context) => {
  if (!proposal.ambiguous && proposal.changes.length === 0) {
    context.addIssue({ code: "custom", path: ["changes"], message: "Belirsiz olmayan öneride en az bir değişiklik bulunmalı." });
  }
  if (proposal.ambiguous && !proposal.clarificationQuestion) {
    context.addIssue({ code: "custom", path: ["clarificationQuestion"], message: "Belirsiz öneride açıklama sorusu bulunmalı." });
  }
});

const aliases: Record<string, CorrectionField> = {
  miktar: "quantity",
  adet: "quantity",
  depo: "warehouse",
  malzeme: "materialName",
  hammadde: "materialName",
  tedarikci: "supplierName",
  tedarikçi: "supplierName",
  belge_no: "documentNumber",
  belge: "documentNumber",
  tarih: "documentDate",
  birim: "unit",
  birim_fiyat: "unitCost",
  fiyat: "unitCost",
};

function normalizeKey(value: string) {
  return value.trim().toLocaleLowerCase("tr-TR").replace(/\s+/g, "_");
}

function parseNumeric(value: string) {
  const numeric = value.replace(/\s*(kg|adet|litre|tl|₺)\s*$/i, "").replace(",", ".").trim();
  const parsed = Number(numeric);
  return Number.isFinite(parsed) ? parsed : null;
}

export function normalizeCorrectionValue(field: CorrectionField, rawValue: string): string | number {
  const value = rawValue.trim();
  if (field === "quantity" || field === "unitCost") {
    const parsed = parseNumeric(value);
    if (parsed === null || parsed < 0 || (field === "quantity" && parsed === 0)) throw new Error("Sayısal değer geçersiz.");
    return parsed;
  }
  if (field === "unit") {
    const unit = value.toLocaleLowerCase("tr-TR");
    if (!["kg", "adet", "litre"].includes(unit)) throw new Error("Birim kg, adet veya litre olmalı.");
    return unit;
  }
  if (!value) throw new Error("Değer boş olamaz.");
  return value;
}

export function parseExactCorrection(message: string) {
  const match = message.trim().match(/^DÜZELT\s+(.+)$/iu);
  if (!match) return null;
  const pairs = match[1].split(";").map((item) => item.trim()).filter(Boolean);
  const changes = pairs.map((pair) => {
    const separator = pair.indexOf("=");
    if (separator < 1) throw new Error("Düzeltme formatı 'alan=değer' olmalı.");
    const alias = normalizeKey(pair.slice(0, separator));
    const field = aliases[alias];
    if (!field) throw new Error(`İzin verilmeyen alan: ${pair.slice(0, separator).trim()}`);
    return { field, newValue: normalizeCorrectionValue(field, pair.slice(separator + 1)) };
  });
  return changes;
}

export function parseSimpleTurkishCorrection(message: string) {
  const text = message.trim();
  const patterns: Array<[RegExp, CorrectionField]> = [
    [/(?:miktar[ıi]|miktarı)\s+([\d.,]+)\s*(kg|adet|litre)?\s*(?:yap|olarak değiştir|yaz)/iu, "quantity"],
    [/(?:depoyu|depo)\s+(.+?)\s+(?:olarak\s+)?(?:değiştir|yap)/iu, "warehouse"],
    [/(?:tedarikçiyi|tedarikciyi)\s+(.+?)\s+(?:olarak\s+)?(?:değiştir|düzelt|yap)/iu, "supplierName"],
    [/(?:malzemeyi|hammaddeyi)\s+(.+?)\s+(?:olarak\s+)?(?:değiştir|düzelt|yap)/iu, "materialName"],
    [/(?:birim fiyatı|fiyatı)\s+([\d.,]+)\s*(?:tl|₺)?\s*(?:yap|olarak değiştir)/iu, "unitCost"],
  ];
  for (const [pattern, field] of patterns) {
    const match = text.match(pattern);
    if (match) return [{ field, newValue: normalizeCorrectionValue(field, match[1]) }];
  }
  const replacement = text.match(/([\d.,]+)\s*(kg|adet|litre)\s+(?:yerine|(?:'|’)yi)\s+([\d.,]+)\s*(kg|adet|litre)?/iu);
  if (replacement) return [{ field: "quantity" as const, oldValue: Number(replacement[1].replace(",", ".")), newValue: Number(replacement[3].replace(",", ".")) }];
  return null;
}
