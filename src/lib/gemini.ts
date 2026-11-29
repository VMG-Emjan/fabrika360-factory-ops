import { readFile } from "node:fs/promises";
import { goodsReceiptExtractionSchema, normalizeDocumentDate, visionPrompt, type GoodsReceiptExtraction } from "@/lib/vision-schema";
import { correctionProposalSchema, normalizeCorrectionValue } from "@/lib/corrections";

async function getApiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  const keyFile = process.env.GEMINI_API_KEY_FILE;
  if (!keyFile) throw new Error("Gemini API anahtarı yapılandırılmamış.");
  return (await readFile(keyFile, "utf8")).replace(/^\uFEFF/, "").trim();
}

async function callGemini(parts: unknown[], responseSchema: unknown) {
  const apiKey = await getApiKey();
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash";
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: { responseMimeType: "application/json", responseSchema, temperature: 0.1 },
    }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok) throw new Error(`Gemini API ${response.status}: ${(await response.text()).slice(0, 400)}`);
  const payload = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("");
  if (!text) throw new Error("Gemini boş yanıt verdi.");
  return { text, model };
}

export async function analyzeDocumentWithGemini(dataBase64: string, mimeType: string): Promise<{ extraction: GoodsReceiptExtraction; model: string }> {
  const responseSchema = {
    type: "object",
    properties: {
      supplierName: { type: "string", nullable: true },
      documentNumber: { type: "string", nullable: true },
      documentDate: { type: "string", nullable: true },
      materialName: { type: "string", nullable: true },
      quantity: { type: "number", nullable: true },
      unit: { type: "string", enum: ["kg", "adet", "litre"], nullable: true },
      unitCost: { type: "number", nullable: true },
      totalCost: { type: "number", nullable: true },
      currency: { type: "string", enum: ["TRY"], nullable: true },
      suggestedWarehouse: { type: "string", nullable: true },
      warnings: { type: "array", items: { type: "string" } },
      needsHumanReview: { type: "boolean" },
    },
    required: ["supplierName", "documentNumber", "documentDate", "materialName", "quantity", "unit", "unitCost", "totalCost", "currency", "suggestedWarehouse", "warnings", "needsHumanReview"],
  };
  const { text, model } = await callGemini([{ text: visionPrompt }, { inlineData: { mimeType, data: dataBase64 } }], responseSchema);
  const extraction = goodsReceiptExtractionSchema.parse(JSON.parse(text));
  return { extraction: { ...extraction, documentDate: normalizeDocumentDate(extraction.documentDate) }, model };
}

export async function analyzeCorrectionWithGemini(input: { message: string; receiptCode: string; expectedVersion: number; currentValues: Record<string, string | number | null> }) {
  const prompt = `Türkçe mal kabul düzeltme mesajını yalnızca izin verilen alanlara JSON değişiklik önerisine dönüştür.
SQL, dosya, URL, kod veya sistem komutu üretme. Belirsizse ambiguous=true yap ve Türkçe açıklama sorusu yaz.
Mevcut değerler: ${JSON.stringify(input.currentValues)}
Kayıt kodu: ${input.receiptCode}; sürüm: ${input.expectedVersion}
Mesaj: ${input.message}`;
  const schema = {
    type: "object",
    properties: {
      receiptCode: { type: "string" },
      expectedVersion: { type: "integer" },
      changes: { type: "array", items: { type: "object", properties: { field: { type: "string", enum: ["supplierName", "documentNumber", "documentDate", "materialName", "quantity", "unit", "warehouse", "unitCost"] }, oldValue: { type: "string", nullable: true }, newValue: { type: "string", nullable: true } }, required: ["field", "oldValue", "newValue"] } },
      ambiguous: { type: "boolean" },
      clarificationQuestion: { type: "string", nullable: true },
    },
    required: ["receiptCode", "expectedVersion", "changes", "ambiguous", "clarificationQuestion"],
  };
  const { text, model } = await callGemini([{ text: prompt }], schema);
  const proposal = correctionProposalSchema.parse(JSON.parse(text));
  return {
    proposal: {
      ...proposal,
      changes: proposal.changes.map((change) => ({
        ...change,
        newValue: change.newValue === null ? null : normalizeCorrectionValue(change.field, String(change.newValue)),
      })),
    },
    model,
  };
}
