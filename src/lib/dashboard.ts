import { prisma } from "@/lib/prisma";
import { resolveInvoiceRecipient } from "@/lib/invoice-recipient";

const round = (value: number, digits = 1) => Number(value.toFixed(digits));

/** Sevkiyat rotasının mamul stoğu ile aynı tanım: sevk edilebilir sayılan durumlar. */
const reservedShipmentStatuses = ["HAZIR", "SEVK_EDILDI", "TESLIM_EDILDI"];

/** Arayüze ham e-posta gitmez; yalnız maskeli değer ve gönderim kararı taşınır. */
function recipientView(email: string) {
  const decision = resolveInvoiceRecipient(email);
  return { masked: decision.masked, allowed: decision.allowed, blockReason: decision.blockReason };
}

export async function getDashboardData() {
  const [
    inventories,
    receipts,
    machines,
    productionOrders,
    packagingRuns,
    shipments,
    invoices,
    employees,
    expenses,
    auditEvents,
    integrationExecutions,
    customers,
  ] = await Promise.all([
    prisma.inventory.findMany({ include: { material: true, warehouse: true }, orderBy: [{ warehouse: { name: "asc" } }, { material: { name: "asc" } }] }),
    prisma.goodsReceipt.findMany({
      include: {
        material: true,
        warehouse: true,
        visionRuns: { orderBy: { createdAt: "desc" }, take: 1 },
        approvalRequests: { include: { events: true, proposals: true }, orderBy: { createdAt: "desc" }, take: 1 },
        correctionEvents: { orderBy: { appliedAt: "desc" }, take: 8 },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.machine.findMany({ include: { packagingRuns: { orderBy: { createdAt: "desc" }, take: 5 } }, orderBy: { name: "asc" } }),
    prisma.productionOrder.findMany({ include: { machine: true, _count: { select: { packagingRuns: true } } }, orderBy: { createdAt: "desc" } }),
    prisma.packagingRun.findMany({ include: { machine: true, order: true, wasteRecords: true }, orderBy: { createdAt: "desc" } }),
    prisma.shipment.findMany({ include: { customer: true, invoice: true }, orderBy: { scheduledAt: "desc" } }),
    prisma.invoice.findMany({ include: { customer: true, shipment: true, deliveries: { orderBy: { createdAt: "desc" } } }, orderBy: { createdAt: "desc" } }),
    prisma.employee.findMany({ include: { attendanceRecords: { orderBy: { workDate: "desc" }, take: 1 }, leaveRecords: true }, orderBy: { firstName: "asc" } }),
    prisma.expense.findMany({ orderBy: { expenseDate: "desc" } }),
    prisma.auditEvent.findMany({ orderBy: { createdAt: "desc" }, take: 12 }),
    prisma.integrationExecution.findMany({ orderBy: { startedAt: "desc" }, take: 10 }),
    prisma.customer.findMany({ orderBy: { name: "asc" } }),
  ]);

  const inventoryRows = inventories.map((item) => ({
    id: item.id,
    materialId: item.materialId,
    warehouseId: item.warehouseId,
    material: item.material.name,
    warehouse: item.warehouse.name,
    location: item.warehouse.location,
    quantity: item.quantity,
    unit: item.material.unit,
    capacityKg: item.warehouse.capacityKg,
    utilization: round((item.quantity / item.warehouse.capacityKg) * 100),
    value: round(item.quantity * item.material.unitCost, 2),
  }));
  const flourTotal = inventoryRows.filter((row) => row.material === "Un").reduce((sum, row) => sum + row.quantity, 0);

  const machineRows = machines.map((machine) => {
    const runs = machine.packagingRuns;
    const total = runs.reduce((sum, run) => sum + run.totalOutput, 0);
    const good = runs.reduce((sum, run) => sum + run.goodOutput, 0);
    const yieldRate = total ? (good / total) * 100 : machine.name === "Makine Z" ? 88 : 94;
    const capacityRate = Math.min(100, (total || machine.capacityPerShift * 0.7) / machine.capacityPerShift * 100);
    return {
      id: machine.id,
      name: machine.name,
      status: machine.status,
      capacity: machine.capacityPerShift,
      yieldRate: round(yieldRate),
      capacityRate: round(capacityRate),
      score: round(Math.min(100, yieldRate * 0.6 + capacityRate * 0.4)),
    };
  });

  const employeeRows = employees.map((employee) => {
    const attendance = employee.attendanceRecords[0];
    const scheduledMinutes = attendance?.scheduledMinutes ?? 480;
    const productiveMinutes = attendance?.productiveMinutes ?? 0;
    const breakMinutes = attendance?.breakMinutes ?? 0;
    const inactiveMinutes = attendance?.inactiveMinutes ?? 0;
    const productiveTarget = Math.max(1, scheduledMinutes - 60);
    const availableMinutes = Math.max(1, scheduledMinutes - breakMinutes);
    const performance = Math.min(100, (productiveMinutes / productiveTarget) * 100);
    const productivity = Math.min(100, (productiveMinutes / availableMinutes) * 100);
    return {
      id: employee.id,
      name: `${employee.firstName} ${employee.lastName}`,
      initials: employee.initials,
      role: employee.role,
      department: employee.department,
      status: employee.status,
      startDate: employee.startDate.toISOString(),
      workDate: attendance?.workDate.toISOString() ?? null,
      scheduledMinutes,
      productiveMinutes,
      breakMinutes,
      inactiveMinutes,
      overtimeMinutes: attendance?.overtimeMinutes ?? 0,
      performance: round(performance),
      productivity: round(productivity),
      leaveUsed: employee.annualLeaveUsed,
      leaveAllowance: employee.annualLeaveAllowance,
      remainingLeave: Math.max(0, employee.annualLeaveAllowance - employee.annualLeaveUsed),
      leaveRecords: employee.leaveRecords
        .sort((a, b) => b.startDate.getTime() - a.startDate.getTime())
        .map((record) => ({
          id: record.id,
          startDate: record.startDate.toISOString(),
          endDate: record.endDate.toISOString(),
          type: record.type,
          status: record.status,
        })),
    };
  });

  const packagingRows = packagingRuns.map((run) => ({
    id: run.id,
    code: run.code,
    orderCode: run.order.code,
    machine: run.machine.name,
    totalOutput: run.totalOutput,
    goodOutput: run.goodOutput,
    wasteOutput: run.wasteOutput,
    yieldRate: round(run.totalOutput ? run.goodOutput / run.totalOutput * 100 : 0),
    wasteRate: round(run.totalOutput ? run.wasteOutput / run.totalOutput * 100 : 0),
    loss: round(run.wasteRecords.reduce((sum, record) => sum + record.estimatedLoss, 0), 2),
    status: run.status,
  }));

  const packedGoodOutput = packagingRows.reduce((sum, row) => sum + row.goodOutput, 0);
  const reservedQuantity = shipments.filter((shipment) => reservedShipmentStatuses.includes(shipment.status)).reduce((sum, shipment) => sum + shipment.quantity, 0);
  const availableStock = packedGoodOutput - reservedQuantity;
  const packagableOrders = productionOrders.filter((order) => order.status === "TAMAMLANDI" && order._count.packagingRuns === 0);
  const nextPackagable = [...packagableOrders].sort((a, b) => (a.completedAt?.getTime() ?? a.createdAt.getTime()) - (b.completedAt?.getTime() ?? b.createdAt.getTime()))[0] ?? null;

  const income = invoices.filter((invoice) => invoice.status !== "DRAFT").reduce((sum, invoice) => sum + invoice.subtotal, 0);
  const expenseTotal = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const fireLoss = packagingRows.reduce((sum, row) => sum + row.loss, 0);
  const machineAverage = machineRows.reduce((sum, row) => sum + row.score, 0) / Math.max(1, machineRows.length);
  const staffAverage = employeeRows.reduce((sum, row) => sum + row.performance, 0) / Math.max(1, employeeRows.length);
  const materialEfficiency = packagingRows.length ? packagingRows.reduce((sum, row) => sum + row.yieldRate, 0) / packagingRows.length : 0;
  const onTimeShipments = shipments.filter((shipment) => shipment.dispatchedAt && shipment.dispatchedAt <= shipment.scheduledAt).length;
  const shipmentRate = shipments.length ? onTimeShipments / shipments.length * 100 : 0;
  const businessScore = Math.min(100, machineAverage * 0.35 + staffAverage * 0.25 + materialEfficiency * 0.2 + shipmentRate * 0.2);

  const alerts = [
    ...packagingRows.filter((row) => row.wasteRate > 5).map((row) => ({ level: "critical", title: "Fire eşiği aşıldı", detail: `${row.code} fire oranı %${row.wasteRate}` })),
    ...shipments.filter((shipment) => shipment.status === "SEVK_EDILDI" && !shipment.invoice).map((shipment) => ({ level: "warning", title: "Faturasız sevkiyat", detail: `${shipment.code} için fatura bulunamadı` })),
    ...receipts.filter((receipt) => receipt.needsHumanReview).map((receipt) => ({ level: "info", title: "Vision kontrolü bekliyor", detail: `${receipt.code} kullanıcı doğrulaması istiyor` })),
  ];

  return {
    generatedAt: new Date().toISOString(),
    summary: {
      flourTotal: round(flourTotal),
      producibleBread: Math.floor(flourTotal / 0.25),
      activeOrders: productionOrders.filter((order) => order.status !== "TAMAMLANDI").length,
      goodOutput: packedGoodOutput,
      availableStock,
      packagableOrders: packagableOrders.length,
      nextPackagable: nextPackagable ? { code: nextPackagable.code, quantity: nextPackagable.completedQuantity, productName: nextPackagable.productName } : null,
      income: round(income, 2),
      expenses: round(expenseTotal, 2),
      operationalResult: round(income - expenseTotal, 2),
      fireLoss: round(fireLoss, 2),
      businessScore: round(businessScore),
    },
    inventories: inventoryRows,
    receipts: receipts.map((receipt) => ({
      id: receipt.id,
      code: receipt.code,
      status: receipt.status,
      version: receipt.version,
      supplierName: receipt.supplierName,
      documentNumber: receipt.documentNumber,
      documentDate: receipt.documentDate?.toISOString() ?? null,
      materialName: receipt.material?.name ?? null,
      materialId: receipt.materialId,
      warehouse: receipt.warehouse?.name ?? null,
      warehouseId: receipt.warehouseId,
      quantity: receipt.quantity,
      unit: receipt.unit,
      unitCost: receipt.unitCost,
      totalCost: receipt.totalCost,
      documentPath: receipt.documentPath,
      warnings: JSON.parse(receipt.visionWarningsJson || "[]"),
      needsHumanReview: receipt.needsHumanReview,
      lastVision: receipt.visionRuns[0] ? {
        model: receipt.visionRuns[0].model,
        status: receipt.visionRuns[0].status,
        durationMs: receipt.visionRuns[0].durationMs,
        n8nExecutionId: receipt.visionRuns[0].n8nExecutionId,
      } : null,
      approval: receipt.approvalRequests[0] ? {
        id: receipt.approvalRequests[0].id,
        code: receipt.approvalRequests[0].code,
        expectedVersion: receipt.approvalRequests[0].expectedVersion,
        status: receipt.approvalRequests[0].status,
        provider: receipt.approvalRequests[0].provider,
        events: receipt.approvalRequests[0].events.length,
        proposals: receipt.approvalRequests[0].proposals.length,
      } : null,
      corrections: receipt.correctionEvents.map((event) => ({ field: event.field, oldValue: event.oldValue, newValue: event.newValue, source: event.source, appliedAt: event.appliedAt.toISOString() })),
    })),
    machines: machineRows,
    productionOrders: productionOrders.map((order) => ({ id: order.id, code: order.code, productName: order.productName, targetQuantity: order.targetQuantity, completedQuantity: order.completedQuantity, status: order.status, machine: order.machine.name, employeeName: order.employeeName, completedAt: order.completedAt?.toISOString() ?? null, packaged: order._count.packagingRuns > 0 })),
    packagingRuns: packagingRows,
    shipments: shipments.map((shipment) => ({ id: shipment.id, code: shipment.code, customer: shipment.customer.name, customerId: shipment.customerId, productName: shipment.productName, quantity: shipment.quantity, unitPrice: shipment.unitPrice, total: shipment.quantity * shipment.unitPrice, status: shipment.status, scheduledAt: shipment.scheduledAt.toISOString(), invoiceId: shipment.invoice?.id ?? null })),
    invoices: invoices.map((invoice) => ({ id: invoice.id, invoiceNumber: invoice.invoiceNumber, customer: invoice.customer.name, recipient: recipientView(invoice.customer.email), shipmentCode: invoice.shipment.code, quantity: invoice.shipment.quantity, unitPrice: invoice.shipment.unitPrice, status: invoice.status, subtotal: invoice.subtotal, taxAmount: invoice.taxAmount, total: invoice.total, pdfPath: invoice.pdfPath, delivery: invoice.deliveries[0] ? { status: invoice.deliveries[0].status, recipientMasked: invoice.deliveries[0].recipientMasked, messageId: invoice.deliveries[0].messageId, n8nExecutionId: invoice.deliveries[0].n8nExecutionId, sentAt: invoice.deliveries[0].sentAt?.toISOString() ?? null } : null })),
    customers: customers.map((customer) => ({ id: customer.id, name: customer.name, recipient: recipientView(customer.email) })),
    employees: employeeRows,
    expenses: expenses.map((expense) => ({ id: expense.id, category: expense.category, description: expense.description, amount: expense.amount, date: expense.expenseDate.toISOString() })),
    efficiency: {
      machineAverage: round(machineAverage),
      staffAverage: round(staffAverage),
      materialEfficiency: round(materialEfficiency),
      shipmentRate: round(shipmentRate),
      businessScore: round(businessScore),
      trend: [
        { day: "Pzt", machine: 82, staff: 84, business: 80 },
        { day: "Sal", machine: 86, staff: 87, business: 84 },
        { day: "Çar", machine: 85, staff: 89, business: 85 },
        { day: "Per", machine: 91, staff: 90, business: 89 },
        { day: "Cum", machine: round(machineAverage), staff: round(staffAverage), business: round(businessScore) },
      ],
    },
    alerts,
    auditEvents: auditEvents.map((event) => ({ id: event.id, entity: event.entity, action: event.action, source: event.source, createdAt: event.createdAt.toISOString() })),
    integrations: integrationExecutions.map((execution) => ({ correlationId: execution.correlationId, workflowName: execution.workflowName, provider: execution.provider, outcome: execution.outcome, n8nExecutionId: execution.n8nExecutionId, startedAt: execution.startedAt.toISOString() })),
    integrationConfig: {
      n8nConfigured: Boolean(process.env.N8N_BASE_URL),
      whatsappRecipientConfigured: Boolean(process.env.WHATSAPP_ALLOWED_PHONE),
      whatsappConfigured: Boolean(process.env.WHATSAPP_ALLOWED_PHONE) && process.env.WHATSAPP_LIVE_ENABLED === "true",
      emailConfigured: Boolean(process.env.DEMO_RECIPIENT_EMAIL),
      liveEmailEnabled: process.env.LIVE_EMAIL_ENABLED === "true",
      visionConfigured: Boolean(process.env.GEMINI_API_KEY_FILE),
    },
  };
}

export type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;
