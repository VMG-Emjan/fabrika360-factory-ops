import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.auditEvent.deleteMany();
  await prisma.integrationExecution.deleteMany();
  await prisma.invoiceDelivery.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.shipment.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.wasteRecord.deleteMany();
  await prisma.packagingRun.deleteMany();
  await prisma.productionOrder.deleteMany();
  await prisma.recipe.deleteMany();
  await prisma.attendanceRecord.deleteMany();
  await prisma.leaveRecord.deleteMany();
  await prisma.employee.deleteMany();
  await prisma.stockAdjustmentRequest.deleteMany();
  await prisma.correctionEvent.deleteMany();
  await prisma.correctionProposal.deleteMany();
  await prisma.approvalEvent.deleteMany();
  await prisma.approvalRequest.deleteMany();
  await prisma.visionRun.deleteMany();
  await prisma.goodsReceiptRevision.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.goodsReceipt.deleteMany();
  await prisma.inventory.deleteMany();
  await prisma.machine.deleteMany();
  await prisma.warehouse.deleteMany();
  await prisma.material.deleteMany();
  await prisma.expense.deleteMany();

  const [un, maya, tuz] = await Promise.all([
    prisma.material.create({ data: { name: "Un", unit: "kg", unitCost: 15 } }),
    prisma.material.create({ data: { name: "Maya", unit: "kg", unitCost: 88 } }),
    prisma.material.create({ data: { name: "Tuz", unit: "kg", unitCost: 12 } }),
  ]);

  const [depo1, depo2] = await Promise.all([
    prisma.warehouse.create({ data: { name: "Depo 1", location: "Ana bina / zemin kat", capacityKg: 1200 } }),
    prisma.warehouse.create({ data: { name: "Depo 2", location: "Üretim hattı yanı", capacityKg: 800 } }),
  ]);

  await prisma.inventory.createMany({
    data: [
      { materialId: un.id, warehouseId: depo1.id, quantity: 45 },
      { materialId: maya.id, warehouseId: depo1.id, quantity: 3.2 },
      { materialId: tuz.id, warehouseId: depo1.id, quantity: 4.5 },
      { materialId: un.id, warehouseId: depo2.id, quantity: 30 },
      { materialId: maya.id, warehouseId: depo2.id, quantity: 2.1 },
      { materialId: tuz.id, warehouseId: depo2.id, quantity: 3.4 },
    ],
  });

  await prisma.recipe.create({ data: { productName: "Somun Ekmek", materialId: un.id, quantityPerUnit: 0.25 } });

  const [machineX, machineY] = await Promise.all([
    prisma.machine.create({ data: { name: "Makine X", capacityPerShift: 1200, status: "Çalışıyor" } }),
    prisma.machine.create({ data: { name: "Makine Y", capacityPerShift: 900, status: "Çalışıyor" } }),
  ]);
  await prisma.machine.create({ data: { name: "Makine Z", capacityPerShift: 650, status: "Bakım planlı" } });

  const order = await prisma.productionOrder.create({
    data: {
      code: "UE-2026-0148",
      productName: "Somun Ekmek",
      targetQuantity: 900,
      completedQuantity: 855,
      status: "TAMAMLANDI",
      machineId: machineX.id,
      employeeName: "Ahmet Yılmaz",
      startedAt: new Date("2026-08-07T05:30:00+03:00"),
      completedAt: new Date("2026-08-07T09:10:00+03:00"),
    },
  });

  const pack = await prisma.packagingRun.create({
    data: {
      code: "PK-2026-0089",
      productionOrderId: order.id,
      machineId: machineY.id,
      totalOutput: 900,
      goodOutput: 855,
      wasteOutput: 45,
      status: "TAMAMLANDI",
    },
  });
  await prisma.wasteRecord.create({ data: { packagingRunId: pack.id, reason: "Gramaj sapması", quantity: 45, estimatedLoss: 168.75 } });

  const [customerX, customerZ] = await Promise.all([
    prisma.customer.create({ data: { name: "X Marketler A.Ş.", email: "demo-x@example.com" } }),
    prisma.customer.create({ data: { name: "Z Gıda Ltd.", email: "demo-z@example.com" } }),
  ]);

  const shipmentX = await prisma.shipment.create({
    data: { code: "SVK-2026-0214", customerId: customerX.id, productName: "Somun Ekmek", quantity: 320, unitPrice: 12, status: "SEVK_EDILDI", scheduledAt: new Date("2026-08-07T10:00:00+03:00"), dispatchedAt: new Date("2026-08-07T10:12:00+03:00") },
  });
  const shipmentZ = await prisma.shipment.create({
    data: { code: "SVK-2026-0215", customerId: customerZ.id, productName: "Somun Ekmek", quantity: 280, unitPrice: 12, status: "HAZIR", scheduledAt: new Date("2026-08-07T13:30:00+03:00") },
  });
  await prisma.invoice.create({ data: { invoiceNumber: "DMO-20260807-0001", shipmentId: shipmentX.id, customerId: customerX.id, status: "PDF_CREATED", subtotal: 3840, taxRate: 0, taxAmount: 0, total: 3840 } });
  await prisma.invoice.create({ data: { invoiceNumber: "DMO-20260807-0002", shipmentId: shipmentZ.id, customerId: customerZ.id, status: "DRAFT", subtotal: 3360, taxRate: 0, taxAmount: 0, total: 3360 } });

  const receipt = await prisma.goodsReceipt.create({
    data: {
      code: "MK-2026-0001",
      status: "VISION_REVIEW",
      version: 1,
      supplierName: "Anadolu Un Sanayi",
      documentNumber: "IRS-10482",
      documentDate: new Date("2026-08-07T08:20:00+03:00"),
      materialId: un.id,
      warehouseId: depo1.id,
      quantity: 5,
      unit: "kg",
      unitCost: 15,
      totalCost: 75,
      visionWarningsJson: JSON.stringify(["Miktar alanı kullanıcı doğrulaması bekliyor"]),
      needsHumanReview: true,
    },
  });
  await prisma.goodsReceiptRevision.create({ data: { goodsReceiptId: receipt.id, version: 1, source: "VISION", snapshotJson: JSON.stringify({ supplierName: "Anadolu Un Sanayi", materialName: "Un", quantity: 5, unit: "kg", warehouse: "Depo 1", unitCost: 15 }) } });

  const employees = [
    ["Ahmet", "Yılmaz", "Hat Operatörü", "Üretim", "AY", 390, 48, 24, 18],
    ["Elif", "Kaya", "Kalite Uzmanı", "Kalite", "EK", 410, 42, 8, 10],
    ["Mehmet", "Demir", "Paketleme Lideri", "Paket", "MD", 372, 55, 33, 6],
    ["Zeynep", "Şahin", "Depo Sorumlusu", "Lojistik", "ZŞ", 402, 45, 18, 14],
    ["Can", "Aydın", "Sevkiyat Uzmanı", "Lojistik", "CA", 360, 62, 40, 0],
  ] as const;
  for (const [firstName, lastName, role, department, initials, productiveMinutes, breakMinutes, inactiveMinutes, overtimeMinutes] of employees) {
    const employee = await prisma.employee.create({ data: { firstName, lastName, role, department, initials, startDate: new Date("2022-03-14"), annualLeaveAllowance: 14, annualLeaveUsed: firstName === "Can" ? 9 : 6, status: "Aktif" } });
    await prisma.attendanceRecord.create({ data: { employeeId: employee.id, workDate: new Date("2026-08-07"), scheduledMinutes: 480, productiveMinutes, breakMinutes, inactiveMinutes, overtimeMinutes } });
  }

  await prisma.expense.createMany({
    data: [
      { category: "Enerji", description: "Günlük elektrik tahakkuku", amount: 980, expenseDate: new Date("2026-08-07") },
      { category: "Lojistik", description: "Yakıt ve sevkiyat gideri", amount: 420, expenseDate: new Date("2026-08-07") },
      { category: "Hammadde", description: "Günlük kullanılan hammadde", amount: 2125, expenseDate: new Date("2026-08-07") },
    ],
  });

  await prisma.auditEvent.createMany({
    data: [
      { entity: "SYSTEM", entityId: "seed", action: "DEMO_RESET", source: "SEED", detailJson: JSON.stringify({ message: "Demo verileri yüklendi" }) },
      { entity: "GOODS_RECEIPT", entityId: receipt.id, action: "VISION_REVIEW", source: "VISION", detailJson: JSON.stringify({ field: "quantity", needsHumanReview: true }) },
    ],
  });
}

main()
  .then(async () => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
