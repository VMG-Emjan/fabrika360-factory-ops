import { prisma } from "@/lib/prisma";

/** Fire başına tahmini mali kayıp (TL/adet) — demo göstergesi. */
export const wasteLossPerUnit = 3.75;

export class PackagingError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "PackagingError";
  }
}

/** Paketlenmeyi bekleyen emir: tamamlanmış ve henüz hiç partisi olmayan. */
export function pendingPackagingFilter() {
  return { status: "TAMAMLANDI", packagingRuns: { none: {} } } as const;
}

/**
 * Paketleme miktarı sabit değildir; tamamlanan üretim emrinden gelir.
 * Aynı emir ikinci kez paketlenemez — mamul stoğu ancak gerçekten üretilen kadar artar.
 */
export async function packageCompletedOrder(input: { wasteOutput: number }) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.productionOrder.findFirst({
      where: pendingPackagingFilter(),
      orderBy: [{ completedAt: "asc" }, { createdAt: "asc" }],
    });
    if (!order) throw new PackagingError("Paketlenecek tamamlanmış üretim emri yok. Önce Üretim ekranından bir emri tamamlayın.", 409);

    const totalOutput = order.completedQuantity;
    if (totalOutput <= 0) throw new PackagingError(`${order.code} tamamlandı ancak üretilen adet 0; paketlenecek çıktı yok.`, 409);
    if (input.wasteOutput > totalOutput) throw new PackagingError(`Fire (${input.wasteOutput} adet) üretilen adedi (${totalOutput} adet) aşamaz.`, 422);

    const machine = await tx.machine.findUnique({ where: { name: "Makine Y" } });
    if (!machine) throw new PackagingError("Paketleme makinesi bulunamadı.", 500);

    const goodOutput = totalOutput - input.wasteOutput;
    const code = `PK-${new Date().getFullYear()}-${String((await tx.packagingRun.count()) + 90).padStart(4, "0")}`;
    const run = await tx.packagingRun.create({
      data: {
        code,
        productionOrderId: order.id,
        machineId: machine.id,
        totalOutput,
        goodOutput,
        wasteOutput: input.wasteOutput,
        status: "TAMAMLANDI",
        wasteRecords: input.wasteOutput > 0
          ? { create: { reason: "Operatör bildirimi", quantity: input.wasteOutput, estimatedLoss: Number((input.wasteOutput * wasteLossPerUnit).toFixed(2)) } }
          : undefined,
      },
    });
    await tx.auditEvent.create({
      data: {
        entity: "PACKAGING_RUN",
        entityId: run.id,
        action: "CREATED",
        source: "WEB_UI",
        detailJson: JSON.stringify({ code: run.code, orderCode: order.code, totalOutput, goodOutput, wasteOutput: input.wasteOutput }),
      },
    });
    return { run, orderCode: order.code };
  });
}
