import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isIntegrationAuthorized } from "@/lib/integration-auth";
import { maskPhone, phoneHash } from "@/lib/security";

const changeSchema = z.object({
  field: z.enum(["materialName", "warehouse", "quantity", "unit", "unitCost"]),
  oldValue: z.union([z.string(), z.number(), z.null()]),
  newValue: z.union([z.string(), z.number(), z.null()]),
});

const requestSchema = z.object({
  action: z.literal("REQUEST"),
  reason: z.string().min(3),
  changes: z.array(changeSchema).min(1).max(5),
});

const approveSchema = z.object({
  action: z.literal("APPROVE"),
  adjustmentId: z.string().min(1),
  expectedVersion: z.number().int().positive(),
  providerMessageId: z.string().min(1),
  phone: z.string().min(3),
});

function valuesMatch(left: string | number | null, right: string | number | null) {
  if (typeof left === "number" || typeof right === "number") return Number(left) === Number(right);
  return String(left ?? "").trim().toLocaleLowerCase("tr-TR") === String(right ?? "").trim().toLocaleLowerCase("tr-TR");
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const raw = await request.text();
  try {
    const input = z.discriminatedUnion("action", [requestSchema, approveSchema]).parse(JSON.parse(raw));
    const receipt = await prisma.goodsReceipt.findUnique({ where: { id }, include: { material: true, warehouse: true } });
    if (!receipt) return Response.json({ error: "Mal kabul kaydı bulunamadı." }, { status: 404 });
    if (receipt.status !== "STOCK_POSTED") return Response.json({ error: "Stok düzeltmesi yalnız stoğa işlenmiş kayıt için açılabilir." }, { status: 409 });

    if (input.action === "REQUEST") {
      const adjustment = await prisma.stockAdjustmentRequest.create({
        data: { goodsReceiptId: id, reason: input.reason, changesJson: JSON.stringify(input.changes) },
      });
      await prisma.auditEvent.create({ data: { entity: "STOCK_ADJUSTMENT", entityId: adjustment.id, action: "REQUESTED", source: "WEB_UI", detailJson: JSON.stringify({ receiptCode: receipt.code, expectedVersion: receipt.version, fields: input.changes.map((change) => change.field) }) } });
      return Response.json({ adjustment, expectedVersion: receipt.version, approvalCommand: `UYGULA DÜZELTME ${adjustment.id} V${receipt.version}` }, { status: 201 });
    }

    const localTest = request.headers.get("x-fabrika360-local-test") === "true" && process.env.ALLOW_LOCAL_TEST_CALLBACKS === "true";
    if (!localTest && !isIntegrationAuthorized(request, raw)) return Response.json({ error: "Yetkisiz stok düzeltme onayı." }, { status: 401 });
    const allowedPhone = process.env.WHATSAPP_ALLOWED_PHONE || "";
    if (!localTest && (!allowedPhone || phoneHash(input.phone) !== phoneHash(allowedPhone))) return Response.json({ error: "Bu telefon stok düzeltmesi onaylayamaz." }, { status: 403 });

    const adjustment = await prisma.stockAdjustmentRequest.findUnique({ where: { id: input.adjustmentId } });
    if (!adjustment || adjustment.goodsReceiptId !== id) return Response.json({ error: "Stok düzeltme talebi bulunamadı." }, { status: 404 });
    const reversalKey = `ADJUSTMENT:${adjustment.id}:REVERSAL`;
    const correctionKey = `ADJUSTMENT:${adjustment.id}:CORRECTION`;
    if (adjustment.status === "APPROVED" || await prisma.stockMovement.findUnique({ where: { idempotencyKey: correctionKey } })) {
      return Response.json({ ok: true, duplicate: true, status: "APPROVED" });
    }

    const changes = z.array(changeSchema).parse(JSON.parse(adjustment.changesJson));
    const current = {
      materialName: receipt.material?.name ?? null,
      warehouse: receipt.warehouse?.name ?? null,
      quantity: receipt.quantity,
      unit: receipt.unit,
      unitCost: receipt.unitCost,
    };
    for (const change of changes) {
      if (!valuesMatch(current[change.field], change.oldValue)) return Response.json({ error: `${change.field} alanının eski değeri güncel kayıtla eşleşmiyor.` }, { status: 409 });
    }
    if (receipt.version !== input.expectedVersion) return Response.json({ error: `Eski sürüm düzeltmesi reddedildi. Güncel sürüm V${receipt.version}.` }, { status: 409 });
    if (!receipt.materialId || !receipt.warehouseId || !receipt.quantity) return Response.json({ error: "Orijinal stok hareketi eksik." }, { status: 422 });

    const materialChange = changes.find((change) => change.field === "materialName");
    const warehouseChange = changes.find((change) => change.field === "warehouse");
    const quantityChange = changes.find((change) => change.field === "quantity");
    const unitChange = changes.find((change) => change.field === "unit");
    const unitCostChange = changes.find((change) => change.field === "unitCost");
    const newMaterial = materialChange ? await prisma.material.findUnique({ where: { name: String(materialChange.newValue) } }) : receipt.material;
    const newWarehouse = warehouseChange ? await prisma.warehouse.findUnique({ where: { name: String(warehouseChange.newValue) } }) : receipt.warehouse;
    const newQuantity = quantityChange ? Number(quantityChange.newValue) : receipt.quantity;
    const newUnitCost = unitCostChange ? Number(unitCostChange.newValue) : receipt.unitCost;
    const newUnit = unitChange ? String(unitChange.newValue) : receipt.unit;
    if (!newMaterial || !newWarehouse || !newQuantity || newQuantity <= 0 || newUnitCost === null || newUnitCost === undefined || newUnitCost < 0) return Response.json({ error: "Düzeltilmiş stok değerleri geçersiz." }, { status: 422 });

    const result = await prisma.$transaction(async (tx) => {
      const originalInventory = await tx.inventory.findUniqueOrThrow({ where: { materialId_warehouseId: { materialId: receipt.materialId!, warehouseId: receipt.warehouseId! } } });
      if (originalInventory.quantity < receipt.quantity!) throw new Error("Ters hareket için yeterli mevcut stok yok.");
      await tx.inventory.update({ where: { id: originalInventory.id }, data: { quantity: { decrement: receipt.quantity! } } });
      await tx.stockMovement.create({ data: { idempotencyKey: reversalKey, materialId: receipt.materialId!, warehouseId: receipt.warehouseId!, goodsReceiptId: receipt.id, type: "REVERSAL", quantity: -receipt.quantity!, reference: `${receipt.code}/DÜZELTME` } });
      await tx.inventory.upsert({ where: { materialId_warehouseId: { materialId: newMaterial.id, warehouseId: newWarehouse.id } }, create: { materialId: newMaterial.id, warehouseId: newWarehouse.id, quantity: newQuantity }, update: { quantity: { increment: newQuantity } } });
      await tx.stockMovement.create({ data: { idempotencyKey: correctionKey, materialId: newMaterial.id, warehouseId: newWarehouse.id, goodsReceiptId: receipt.id, type: "CORRECTION_IN", quantity: newQuantity, reference: `${receipt.code}/DÜZELTME` } });
      const updated = await tx.goodsReceipt.update({ where: { id }, data: { materialId: newMaterial.id, warehouseId: newWarehouse.id, quantity: newQuantity, unit: newUnit, unitCost: newUnitCost, totalCost: newQuantity * newUnitCost, version: { increment: 1 } } });
      for (const change of changes) {
        await tx.correctionEvent.create({ data: { goodsReceiptId: id, oldVersion: receipt.version, newVersion: updated.version, field: change.field, oldValue: String(change.oldValue ?? ""), newValue: String(change.newValue ?? ""), source: "POST_APPROVAL_ADJUSTMENT", providerMessageId: input.providerMessageId, maskedPhone: maskPhone(input.phone), approvedAt: new Date() } });
      }
      await tx.stockAdjustmentRequest.update({ where: { id: adjustment.id }, data: { status: "APPROVED", resolvedAt: new Date() } });
      await tx.auditEvent.create({ data: { entity: "STOCK_ADJUSTMENT", entityId: adjustment.id, action: "REVERSED_AND_REPOSTED", source: localTest ? "LOCAL_TEST" : "WHATSAPP", detailJson: JSON.stringify({ oldVersion: receipt.version, newVersion: updated.version, reversalKey, correctionKey }) } });
      return updated;
    });
    return Response.json({ ok: true, duplicate: false, receipt: result, reversalKey, correctionKey });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Stok düzeltmesi işlenemedi." }, { status: 422 });
  }
}
