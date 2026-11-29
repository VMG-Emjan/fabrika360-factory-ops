import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  tx: {
    productionOrder: { findFirst: vi.fn() },
    machine: { findUnique: vi.fn() },
    packagingRun: { count: vi.fn(), create: vi.fn() },
    auditEvent: { create: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: (handler: (tx: unknown) => unknown) => handler(mocks.tx) },
}));

const { PackagingError, packageCompletedOrder, pendingPackagingFilter } = await import("@/lib/packaging");
const tx = mocks.tx;

const order = { id: "order-1", code: "UE-2026-0150", productName: "Somun Ekmek", completedQuantity: 18, status: "TAMAMLANDI" };

beforeEach(() => {
  vi.clearAllMocks();
  tx.productionOrder.findFirst.mockResolvedValue(order);
  tx.machine.findUnique.mockResolvedValue({ id: "machine-y", name: "Makine Y" });
  tx.packagingRun.count.mockResolvedValue(5);
  tx.packagingRun.create.mockImplementation(({ data }: { data: Record<string, unknown> }) => ({ id: "run-1", ...data }));
  tx.auditEvent.create.mockResolvedValue({});
});

describe("paketleme üretim emrine bağlı", () => {
  it("yalnız tamamlanmış ve henüz paketlenmemiş emri arar", async () => {
    await packageCompletedOrder({ wasteOutput: 0 });
    expect(tx.productionOrder.findFirst.mock.calls[0][0].where).toEqual(pendingPackagingFilter());
    expect(pendingPackagingFilter()).toEqual({ status: "TAMAMLANDI", packagingRuns: { none: {} } });
  });

  it("miktarı sabitten değil emrin tamamlanan adedinden alır", async () => {
    const { run } = await packageCompletedOrder({ wasteOutput: 0 });
    expect(run.totalOutput).toBe(18);
    expect(run.goodOutput).toBe(18);
    expect(run.productionOrderId).toBe("order-1");
  });

  it("fire girildiğinde sağlam çıktıyı düşürür ve fire kaydı açar", async () => {
    const { run } = await packageCompletedOrder({ wasteOutput: 3 });
    expect(run.totalOutput).toBe(18);
    expect(run.goodOutput).toBe(15);
    expect(tx.packagingRun.create.mock.calls[0][0].data.wasteRecords).toEqual({ create: { reason: "Operatör bildirimi", quantity: 3, estimatedLoss: 11.25 } });
  });

  it("fire 0 ise fire kaydı açmaz", async () => {
    await packageCompletedOrder({ wasteOutput: 0 });
    expect(tx.packagingRun.create.mock.calls[0][0].data.wasteRecords).toBeUndefined();
  });

  it("paketlenecek emir yoksa parti oluşturmaz", async () => {
    tx.productionOrder.findFirst.mockResolvedValue(null);
    await expect(packageCompletedOrder({ wasteOutput: 0 })).rejects.toMatchObject({ status: 409 });
    expect(tx.packagingRun.create).not.toHaveBeenCalled();
  });

  it("fire üretilen adedi aşarsa reddeder", async () => {
    await expect(packageCompletedOrder({ wasteOutput: 19 })).rejects.toBeInstanceOf(PackagingError);
    expect(tx.packagingRun.create).not.toHaveBeenCalled();
  });

  it("tamamlanan adet 0 ise hayali çıktı üretmez", async () => {
    tx.productionOrder.findFirst.mockResolvedValue({ ...order, completedQuantity: 0 });
    await expect(packageCompletedOrder({ wasteOutput: 0 })).rejects.toMatchObject({ status: 409 });
    expect(tx.packagingRun.create).not.toHaveBeenCalled();
  });
});
