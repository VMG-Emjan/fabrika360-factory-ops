import { readFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { analyzeDocumentWithGemini } from "@/lib/gemini";
import { goodsReceiptExtractionSchema, type GoodsReceiptExtraction } from "@/lib/vision-schema";
import { sha256 } from "@/lib/security";

const workflowName = "Fabrika360 — 01 Mal Kabul Vision";

function mimeFromPath(filePath: string) {
  const ext = path.extname(filePath).toLowerCase();
  return ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : ext === ".pdf" ? "application/pdf" : "image/jpeg";
}

/** Türkçe ekler sona gelir: "Un" -> "Unu". İki karaktere kadar ek tolere edilir. */
const suffixTolerance = 2;
const tokenSeparator = /[\s.,;:/()\-_'"]+/;
const trLower = (value: string) => value.toLocaleLowerCase("tr-TR");

/**
 * Vision belgeyi doğru okusa bile ana veride karşılığı olmayabilir: irsaliyede
 * "Ekmeklik Buğday Unu" yazarken ana veride yalnız "Un" bulunur.
 *
 * Önce ana veri adının okunan adı içermesine bakılır. Bulunamazsa okunan ad
 * kelimelere ayrılır ve ana veri adı bir kelimeye eşit mi ya da o kelimenin
 * kökü mü diye bakılır. Ham alt dize araması KULLANILMAZ: "Un" iki karakter
 * olduğu için "Bulunmayan Ürün" gibi ilgisiz metinlerle eşleşirdi.
 */
export function findMasterDataMatch(names: string[], extracted: string | null | undefined) {
  if (!extracted) return null;
  const needle = trLower(extracted).trim();
  const direct = names.find((name) => trLower(name).includes(needle));
  if (direct) return direct;
  const tokens = needle.split(tokenSeparator).filter(Boolean);
  return names.find((name) => {
    const target = trLower(name);
    return tokens.some((token) => token === target || (token.startsWith(target) && token.length - target.length <= suffixTolerance));
  }) ?? null;
}

export class VisionRunError extends Error {
  constructor(message: string, readonly status: number, readonly correlationId?: string) {
    super(message);
    this.name = "VisionRunError";
  }
}

export type VisionRunResult = {
  receipt: Awaited<ReturnType<typeof prisma.goodsReceipt.update>>;
  extraction: GoodsReceiptExtraction;
  source: string;
  correlationId: string;
  executionId?: string;
  model: string;
};

/**
 * Bir mal kabul kaydının belgesini Gemini Vision ile okur ve sonucu kayda işler.
 * Hem web arayüzü taraması hem Telegram girişi bu tek yolu kullanır; ikinci bir
 * Vision kod yolu oluşturulmaz.
 */
export async function runVisionForReceipt(id: string): Promise<VisionRunResult> {
  const receipt = await prisma.goodsReceipt.findUnique({ where: { id } });
  if (!receipt?.documentPath) throw new VisionRunError("Belge fotoğrafı bulunamadı.", 404);
  const buffer = await readFile(receipt.documentPath);
  const mimeType = mimeFromPath(receipt.documentPath);
  const correlationId = randomUUID();
  const startedAt = Date.now();
  await prisma.goodsReceipt.update({ where: { id }, data: { status: "VISION_PROCESSING" } });
  try {
    let result: { extraction: unknown; model: string; durationMs?: number; executionId?: string };
    let source = "N8N";
    try {
      const response = await fetch(process.env.N8N_VISION_WEBHOOK_URL || "", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-fabrika360-service-secret": process.env.N8N_SERVICE_SECRET || "" },
        body: JSON.stringify({ receiptId: id, correlationId, mimeType, dataBase64: buffer.toString("base64") }),
        signal: AbortSignal.timeout(55_000),
      });
      if (!response.ok) throw new Error(`n8n Vision webhook ${response.status}`);
      result = await response.json();
    } catch (n8nError) {
      source = "DIRECT_FALLBACK";
      const direct = await analyzeDocumentWithGemini(buffer.toString("base64"), mimeType);
      result = { ...direct, durationMs: Date.now() - startedAt };
      await prisma.auditEvent.create({ data: { entity: "GOODS_RECEIPT", entityId: id, action: "N8N_VISION_FALLBACK", source, detailJson: JSON.stringify({ error: n8nError instanceof Error ? n8nError.message : "unknown" }) } });
    }
    const rawExtraction = goodsReceiptExtractionSchema.parse(result.extraction);
    const [materials, warehouses] = await Promise.all([prisma.material.findMany(), prisma.warehouse.findMany()]);
    const materialName = findMasterDataMatch(materials.map((row) => row.name), rawExtraction.materialName);
    const warehouseName = findMasterDataMatch(warehouses.map((row) => row.name), rawExtraction.suggestedWarehouse);
    const material = materialName ? materials.find((row) => row.name === materialName) ?? null : null;
    const warehouse = warehouseName ? warehouses.find((row) => row.name === warehouseName) ?? null : null;

    // Eşleşmeyen ana veri sessizce geçilmez: kayıt "temiz" görünüp onaya
    // gidemeyecek duruma düşmemeli. Eksik eşleşme insan kontrolü gerektirir.
    const warnings = [...rawExtraction.warnings];
    if (rawExtraction.materialName && !material) warnings.push(`Hammadde "${rawExtraction.materialName}" ana veride eşleşmedi; arayüzden seçilmeli.`);
    if (rawExtraction.suggestedWarehouse && !warehouse) warnings.push(`Depo "${rawExtraction.suggestedWarehouse}" ana veride eşleşmedi; arayüzden seçilmeli.`);
    const extraction: GoodsReceiptExtraction = {
      ...rawExtraction,
      warnings,
      needsHumanReview: rawExtraction.needsHumanReview || !material || !warehouse,
    };

    const updated = await prisma.goodsReceipt.update({
      where: { id },
      data: {
        status: "VISION_REVIEW",
        supplierName: extraction.supplierName,
        documentNumber: extraction.documentNumber,
        documentDate: extraction.documentDate ? new Date(extraction.documentDate) : null,
        materialId: material?.id,
        warehouseId: warehouse?.id,
        quantity: extraction.quantity,
        unit: extraction.unit,
        unitCost: extraction.unitCost,
        totalCost: extraction.totalCost ?? ((extraction.quantity ?? 0) * (extraction.unitCost ?? 0)),
        currency: extraction.currency ?? "TRY",
        visionWarningsJson: JSON.stringify(extraction.warnings),
        needsHumanReview: extraction.needsHumanReview,
      },
    });
    // VisionRun modelin SÖYLEDİĞİNİ saklar; sistemin çıkardığı sonuç kayda işlenir.
    // İkisi ayrı tutulur ki "model ne okudu" sorusu sonradan cevaplanabilsin.
    await prisma.visionRun.create({ data: { goodsReceiptId: id, correlationId, model: result.model, status: "SUCCESS", durationMs: result.durationMs ?? Date.now() - startedAt, extractionJson: JSON.stringify(rawExtraction), rawResponseHash: sha256(JSON.stringify(rawExtraction)), n8nExecutionId: result.executionId } });
    // Aynı kayıt yeniden taranabilir (Telegram'dan tekrar gönderim, arayüzden tekrar tarama).
    // Sürüm anahtarı (goodsReceiptId, version) benzersizdir; yeniden tarama çakışma değil güncellemedir.
    await prisma.goodsReceiptRevision.upsert({
      where: { goodsReceiptId_version: { goodsReceiptId: id, version: updated.version } },
      create: { goodsReceiptId: id, version: updated.version, source: "VISION", snapshotJson: JSON.stringify(extraction) },
      update: { source: "VISION", snapshotJson: JSON.stringify(extraction) },
    });
    await prisma.integrationExecution.create({ data: { correlationId, workflowName, provider: source, outcome: "SUCCESS", n8nExecutionId: result.executionId, finishedAt: new Date(), detailJson: JSON.stringify({ model: result.model }) } });
    return { receipt: updated, extraction, source, correlationId, executionId: result.executionId, model: result.model };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Vision işlemi başarısız.";
    // Hata yolu kendisi patlamamalı: başarı yolunda bu correlationId ile kayıt açılmış
    // olabilir. `create` kullanmak gerçek hatayı gizleyen ikinci bir hata üretir.
    const failedRun = { goodsReceiptId: id, correlationId, model: process.env.GEMINI_MODEL || "unknown", status: "FAILED", durationMs: Date.now() - startedAt, extractionJson: "{}", errorMessage: message };
    const failedExecution = { correlationId, workflowName, provider: "N8N", outcome: "FAILED", finishedAt: new Date(), detailJson: JSON.stringify({ error: message }) };
    await prisma.$transaction([
      prisma.goodsReceipt.update({ where: { id }, data: { status: "VISION_REVIEW", needsHumanReview: true, visionWarningsJson: JSON.stringify([message]) } }),
      prisma.visionRun.upsert({ where: { correlationId }, create: failedRun, update: { status: "FAILED", errorMessage: message } }),
      prisma.integrationExecution.upsert({ where: { correlationId }, create: failedExecution, update: { outcome: "FAILED", finishedAt: new Date(), detailJson: failedExecution.detailJson } }),
    ]);
    throw new VisionRunError(message, 422, correlationId);
  }
}
