import type { Prisma, ProductionOrder } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Demo kapsamı bilinçli olarak dar: üretim yalnız Un stoğunu tüketir.
 * Tuz ve Maya ekranda görünür ama hiçbir zaman düşülmez; reçetede de yer almazlar.
 */
export const consumableMaterialName = "Un";

export type FlourConsumption = {
  materialName: string;
  requiredQuantity: number;
  unit: string;
  movements: Array<{ warehouse: string; quantity: number; remaining: number }>;
};

const round = (value: number) => Number(value.toFixed(3));

/** Un stoğunu depolara yayarak düşer. En dolu depodan başlar, yetmezse sıradakine geçer. */
async function consumeFlour(tx: Prisma.TransactionClient, order: ProductionOrder, producedQuantity: number): Promise<FlourConsumption | null> {
  const recipe = await tx.recipe.findFirst({ where: { productName: order.productName }, include: { material: true } });
  if (!recipe || recipe.material.name !== consumableMaterialName) return null;

  const required = round(recipe.quantityPerUnit * producedQuantity);
  if (required <= 0) return null;

  const inventories = await tx.inventory.findMany({
    where: { materialId: recipe.materialId, quantity: { gt: 0 } },
    include: { warehouse: true },
    orderBy: { quantity: "desc" },
  });
  const available = round(inventories.reduce((sum, row) => sum + row.quantity, 0));
  if (available < required) {
    throw new Error(`${consumableMaterialName} stoğu yetersiz. Gereken ${required} ${recipe.material.unit}, kullanılabilir ${available} ${recipe.material.unit}.`);
  }

  const movements: FlourConsumption["movements"] = [];
  let remaining = required;
  for (const inventory of inventories) {
    if (remaining <= 0) break;
    const taken = round(Math.min(remaining, inventory.quantity));
    const updated = await tx.inventory.update({ where: { id: inventory.id }, data: { quantity: { decrement: taken } } });
    await tx.stockMovement.create({
      data: {
        // Aynı emir iki kez tamamlanamaz; tamamlansa bile bu anahtar ikinci düşümü engeller.
        idempotencyKey: `PRODUCTION:${order.id}:${inventory.warehouseId}`,
        materialId: recipe.materialId,
        warehouseId: inventory.warehouseId,
        type: "PRODUCTION_OUT",
        quantity: taken,
        reference: order.code,
      },
    });
    movements.push({ warehouse: inventory.warehouse.name, quantity: taken, remaining: round(updated.quantity) });
    remaining = round(remaining - taken);
  }

  return { materialName: recipe.material.name, requiredQuantity: required, unit: recipe.material.unit, movements };
}

/** Emri tamamlar ve aynı işlemde reçeteye göre Un düşer. Stok yetmezse emir tamamlanmaz. */
export async function completeProductionOrder(orderId: string) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.productionOrder.findUnique({ where: { id: orderId } });
    if (!order) throw new Error("Üretim emri bulunamadı.");
    if (order.status === "TAMAMLANDI") throw new Error(`${order.code} zaten tamamlanmış.`);

    const producedQuantity = order.targetQuantity;
    const consumption = await consumeFlour(tx, order, producedQuantity);
    const updated = await tx.productionOrder.update({
      where: { id: order.id },
      data: { status: "TAMAMLANDI", completedQuantity: producedQuantity, completedAt: new Date() },
    });
    await tx.auditEvent.create({
      data: {
        entity: "PRODUCTION_ORDER",
        entityId: order.id,
        action: "COMPLETED",
        source: "WEB_UI",
        detailJson: JSON.stringify({
          code: order.code,
          completedQuantity: producedQuantity,
          consumedMaterial: consumption?.materialName ?? null,
          consumedQuantity: consumption?.requiredQuantity ?? 0,
        }),
      },
    });
    return { order: updated, consumption };
  });
}
