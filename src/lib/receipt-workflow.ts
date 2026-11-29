import type { Prisma, GoodsReceipt } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { CorrectionChange, CorrectionField } from "@/lib/corrections";

type ReceiptWithNames = GoodsReceipt & { material: { name: string } | null; warehouse: { name: string } | null };

export function receiptValues(receipt: ReceiptWithNames): Record<CorrectionField, string | number | null> {
  return {
    supplierName: receipt.supplierName,
    documentNumber: receipt.documentNumber,
    documentDate: receipt.documentDate?.toISOString().slice(0, 10) ?? null,
    materialName: receipt.material?.name ?? null,
    quantity: receipt.quantity,
    unit: receipt.unit,
    warehouse: receipt.warehouse?.name ?? null,
    unitCost: receipt.unitCost,
  };
}

function sameValue(left: string | number | null, right: string | number | null) {
  if (typeof left === "number" || typeof right === "number") return Number(left) === Number(right);
  return String(left ?? "").trim().toLocaleLowerCase("tr-TR") === String(right ?? "").trim().toLocaleLowerCase("tr-TR");
}

export async function applyReceiptChanges(input: {
  receiptId: string;
  expectedVersion: number;
  changes: Array<Pick<CorrectionChange, "field" | "newValue"> & { oldValue?: string | number | null }>;
  source: string;
  providerMessageId?: string;
  maskedPhone?: string;
  model?: string;
}) {
  return prisma.$transaction(async (tx) => {
    const receipt = await tx.goodsReceipt.findUnique({ where: { id: input.receiptId }, include: { material: true, warehouse: true } });
    if (!receipt) throw new Error("Mal kabul kaydı bulunamadı.");
    if (receipt.status === "STOCK_POSTED") throw new Error("Stoğa işlenmiş kayıt doğrudan değiştirilemez; düzeltme hareketi açılmalı.");
    if (receipt.version !== input.expectedVersion) throw new Error(`Sürüm güncel değil. Güncel sürüm V${receipt.version}.`);
    const current = receiptValues(receipt);
    const update: Prisma.GoodsReceiptUpdateInput = {};

    for (const change of input.changes) {
      if (change.oldValue !== undefined && !sameValue(current[change.field], change.oldValue)) {
        throw new Error(`${change.field} alanının eski değeri güncel kayıtla eşleşmiyor.`);
      }
      if (change.field === "materialName") {
        const material = await tx.material.findFirst({ where: { name: { equals: String(change.newValue) } } });
        if (!material) throw new Error("Hammadde sistemde bulunamadı.");
        update.material = { connect: { id: material.id } };
      } else if (change.field === "warehouse") {
        const warehouse = await tx.warehouse.findFirst({ where: { name: { equals: String(change.newValue) } } });
        if (!warehouse) throw new Error("Depo sistemde bulunamadı.");
        update.warehouse = { connect: { id: warehouse.id } };
      } else if (change.field === "documentDate") {
        const parsed = new Date(String(change.newValue));
        if (Number.isNaN(parsed.getTime())) throw new Error("Belge tarihi geçersiz.");
        update.documentDate = parsed;
      } else {
        (update as Record<string, unknown>)[change.field] = change.newValue;
      }
    }

    const quantity = Number((update as { quantity?: number }).quantity ?? receipt.quantity ?? 0);
    const unitCost = Number((update as { unitCost?: number }).unitCost ?? receipt.unitCost ?? 0);
    update.totalCost = quantity * unitCost;
    update.version = { increment: 1 };
    update.status = `APPROVAL_PENDING_V${receipt.version + 1}`;
    update.needsHumanReview = false;

    const updated = await tx.goodsReceipt.update({ where: { id: receipt.id }, data: update, include: { material: true, warehouse: true } });
    for (const change of input.changes) {
      await tx.correctionEvent.create({
        data: {
          goodsReceiptId: receipt.id,
          oldVersion: receipt.version,
          newVersion: updated.version,
          field: change.field,
          oldValue: current[change.field] === null ? null : String(current[change.field]),
          newValue: change.newValue === null ? null : String(change.newValue),
          source: input.source,
          providerMessageId: input.providerMessageId,
          maskedPhone: input.maskedPhone,
          model: input.model,
          approvedAt: new Date(),
        },
      });
    }
    await tx.goodsReceiptRevision.create({ data: { goodsReceiptId: receipt.id, version: updated.version, source: input.source, snapshotJson: JSON.stringify(receiptValues(updated)) } });
    await tx.approvalRequest.updateMany({ where: { goodsReceiptId: receipt.id, status: "PENDING" }, data: { expectedVersion: updated.version } });
    await tx.auditEvent.create({ data: { entity: "GOODS_RECEIPT", entityId: receipt.id, action: "CORRECTION_APPLIED", source: input.source, detailJson: JSON.stringify({ oldVersion: receipt.version, newVersion: updated.version, fields: input.changes.map((change) => change.field) }) } });
    return updated;
  });
}

export async function postReceiptToStock(input: { receiptId: string; expectedVersion: number; approvalRequestId: string; source: string }) {
  return prisma.$transaction(async (tx) => {
    const receipt = await tx.goodsReceipt.findUnique({ where: { id: input.receiptId } });
    if (!receipt) throw new Error("Mal kabul kaydı bulunamadı.");
    if (receipt.version !== input.expectedVersion) throw new Error(`Eski sürüm onayı reddedildi. Güncel sürüm V${receipt.version}.`);
    if (!receipt.materialId || !receipt.warehouseId || !receipt.quantity) throw new Error("Stok için gerekli alanlar eksik.");
    const idempotencyKey = `RECEIPT:${receipt.id}:V${receipt.version}`;
    const existing = await tx.stockMovement.findUnique({ where: { idempotencyKey } });
    if (existing) return { receipt, movement: existing, duplicate: true };
    const inventory = await tx.inventory.upsert({
      where: { materialId_warehouseId: { materialId: receipt.materialId, warehouseId: receipt.warehouseId } },
      create: { materialId: receipt.materialId, warehouseId: receipt.warehouseId, quantity: receipt.quantity },
      update: { quantity: { increment: receipt.quantity } },
    });
    const movement = await tx.stockMovement.create({ data: { idempotencyKey, materialId: receipt.materialId, warehouseId: receipt.warehouseId, goodsReceiptId: receipt.id, type: "IN", quantity: receipt.quantity, reference: receipt.code } });
    const updated = await tx.goodsReceipt.update({ where: { id: receipt.id }, data: { status: "STOCK_POSTED", needsHumanReview: false } });
    await tx.approvalRequest.update({ where: { id: input.approvalRequestId }, data: { status: "APPROVED" } });
    await tx.auditEvent.create({ data: { entity: "GOODS_RECEIPT", entityId: receipt.id, action: "STOCK_POSTED", source: input.source, detailJson: JSON.stringify({ quantity: receipt.quantity, inventoryQuantity: inventory.quantity, version: receipt.version }) } });
    return { receipt: updated, movement, duplicate: false };
  });
}
