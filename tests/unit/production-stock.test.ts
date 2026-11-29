import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  tx: {
    productionOrder: { findUnique: vi.fn(), update: vi.fn() },
    recipe: { findFirst: vi.fn() },
    inventory: { findMany: vi.fn(), update: vi.fn() },
    stockMovement: { create: vi.fn() },
    auditEvent: { create: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: (handler: (tx: unknown) => unknown) => handler(mocks.tx) },
}));

const { completeProductionOrder, consumableMaterialName } = await import("@/lib/production-stock");
const tx = mocks.tx;

const order = { id: "order-1", code: "UE-2026-0153", productName: "Somun Ekmek", targetQuantity: 20, status: "PLANLANDI" };
const flourRecipe = { materialId: "mat-un", quantityPerUnit: 0.25, material: { name: "Un", unit: "kg" } };

beforeEach(() => {
  vi.clearAllMocks();
  tx.productionOrder.findUnique.mockResolvedValue(order);
  tx.productionOrder.update.mockImplementation(({ data }: { data: Record<string, unknown> }) => ({ ...order, ...data }));
  tx.recipe.findFirst.mockResolvedValue(flourRecipe);
  tx.inventory.findMany.mockResolvedValue([
    { id: "inv-1", warehouseId: "wh-1", quantity: 202, warehouse: { name: "Depo 1" } },
    { id: "inv-2", warehouseId: "wh-2", quantity: 30, warehouse: { name: "Depo 2" } },
  ]);
  tx.inventory.update.mockImplementation(({ where }: { where: { id: string } }) => ({ id: where.id, quantity: 0 }));
  tx.stockMovement.create.mockImplementation(({ data }: { data: Record<string, unknown> }) => data);
  tx.auditEvent.create.mockResolvedValue({});
});

describe("üretim tamamlanınca un düşer", () => {
  it("yalnız un tüketir; demo kapsamı bu malzemeyle sınırlı", () => {
    expect(consumableMaterialName).toBe("Un");
  });

  it("reçeteye göre 20 adet için 5 kg un düşer", async () => {
    const { consumption } = await completeProductionOrder("order-1");
    expect(consumption?.requiredQuantity).toBe(5);
    expect(consumption?.materialName).toBe("Un");
    expect(tx.inventory.update).toHaveBeenCalledOnce();
    expect(tx.inventory.update.mock.calls[0][0]).toMatchObject({ where: { id: "inv-1" }, data: { quantity: { decrement: 5 } } });
  });

  it("stok hareketini emre bağlı idempotent anahtarla yazar", async () => {
    await completeProductionOrder("order-1");
    expect(tx.stockMovement.create.mock.calls[0][0].data).toMatchObject({
      idempotencyKey: "PRODUCTION:order-1:wh-1",
      type: "PRODUCTION_OUT",
      quantity: 5,
      reference: "UE-2026-0153",
    });
  });

  it("reçetesi un olmayan ürün stok düşmez", async () => {
    tx.recipe.findFirst.mockResolvedValue({ materialId: "mat-tuz", quantityPerUnit: 0.01, material: { name: "Tuz", unit: "kg" } });
    const { consumption } = await completeProductionOrder("order-1");
    expect(consumption).toBeNull();
    expect(tx.inventory.update).not.toHaveBeenCalled();
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
  });

  it("reçete yoksa emri yine tamamlar ama stok düşmez", async () => {
    tx.recipe.findFirst.mockResolvedValue(null);
    const { order: updated, consumption } = await completeProductionOrder("order-1");
    expect(consumption).toBeNull();
    expect(updated.status).toBe("TAMAMLANDI");
  });

  it("tek depo yetmezse ikinci depoya taşar", async () => {
    tx.productionOrder.findUnique.mockResolvedValue({ ...order, targetQuantity: 900 });
    const { consumption } = await completeProductionOrder("order-1");
    expect(consumption?.requiredQuantity).toBe(225);
    expect(consumption?.movements).toEqual([
      { warehouse: "Depo 1", quantity: 202, remaining: 0 },
      { warehouse: "Depo 2", quantity: 23, remaining: 0 },
    ]);
  });

  it("stok yetersizse emir tamamlanmaz", async () => {
    tx.productionOrder.findUnique.mockResolvedValue({ ...order, targetQuantity: 5000 });
    await expect(completeProductionOrder("order-1")).rejects.toThrow(/stoğu yetersiz/);
    expect(tx.productionOrder.update).not.toHaveBeenCalled();
  });

  it("zaten tamamlanmış emri ikinci kez tamamlamaz", async () => {
    tx.productionOrder.findUnique.mockResolvedValue({ ...order, status: "TAMAMLANDI" });
    await expect(completeProductionOrder("order-1")).rejects.toThrow(/zaten tamamlanmış/);
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
  });
});
