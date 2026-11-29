import { z } from "zod";
import { prisma } from "@/lib/prisma";

const shipmentSchema = z.object({
  customerId: z.string().min(1),
  productName: z.string().optional(),
  quantity: z.number().int().positive(),
  unitPrice: z.number().positive(),
  dispatchNow: z.boolean().default(false),
});

export async function POST(request: Request) {
  try {
    const input = shipmentSchema.parse(await request.json());
    const [packed, shipped, customer, lastRun] = await Promise.all([
      prisma.packagingRun.aggregate({ _sum: { goodOutput: true } }),
      prisma.shipment.aggregate({ where: { status: { in: ["HAZIR", "SEVK_EDILDI", "TESLIM_EDILDI"] } }, _sum: { quantity: true } }),
      prisma.customer.findUnique({ where: { id: input.customerId } }),
      // Sevk edilen ürün adı sabit değil; en son paketlenen partinin üretim emrinden gelir.
      prisma.packagingRun.findFirst({ include: { order: true }, orderBy: { createdAt: "desc" } }),
    ]);
    if (!customer) return Response.json({ error: "Müşteri bulunamadı." }, { status: 404 });
    const productName = input.productName ?? lastRun?.order.productName ?? "Somun Ekmek";
    const available = (packed._sum.goodOutput ?? 0) - (shipped._sum.quantity ?? 0);
    if (input.quantity > available) return Response.json({ error: `Mamul stoğu yetersiz. Kullanılabilir: ${available} adet.` }, { status: 409 });
    const sequence = await prisma.shipment.count() + 214;
    const code = `SVK-${new Date().getFullYear()}-${String(sequence).padStart(4, "0")}`;
    const invoiceSequence = await prisma.invoice.count() + 1;
    const invoiceNumber = `DMO-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${String(invoiceSequence).padStart(4, "0")}`;
    const result = await prisma.$transaction(async (tx) => {
      const shipment = await tx.shipment.create({ data: { code, customerId: input.customerId, productName, quantity: input.quantity, unitPrice: input.unitPrice, status: input.dispatchNow ? "SEVK_EDILDI" : "HAZIR", scheduledAt: new Date(), dispatchedAt: input.dispatchNow ? new Date() : null } });
      const subtotal = input.quantity * input.unitPrice;
      const invoice = await tx.invoice.create({ data: { invoiceNumber, shipmentId: shipment.id, customerId: input.customerId, status: "DRAFT", subtotal, taxRate: 0, taxAmount: 0, total: subtotal } });
      await tx.auditEvent.create({ data: { entity: "SHIPMENT", entityId: shipment.id, action: "CREATED", source: "WEB_UI", detailJson: JSON.stringify({ invoiceId: invoice.id, quantity: input.quantity }) } });
      return { shipment, invoice };
    });
    return Response.json({ ...result, replyText: `${result.shipment.code} oluşturuldu • ${result.invoice.invoiceNumber} kesildi` }, { status: 201 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Sevkiyat oluşturulamadı." }, { status: 422 });
  }
}
