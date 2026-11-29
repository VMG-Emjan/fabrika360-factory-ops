import { prisma } from "@/lib/prisma";
import { buildInvoicePdf, persistInvoicePdf } from "@/lib/pdf";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const url = new URL(request.url);
  const preview = url.searchParams.get("preview") === "1";
  const authorized = request.headers.get("x-fabrika360-service-secret") === process.env.N8N_SERVICE_SECRET;
  if (!preview && !authorized) return Response.json({ error: "Yetkisiz PDF isteği." }, { status: 401 });
  const invoice = await prisma.invoice.findUnique({ where: { id }, include: { customer: true, shipment: true } });
  if (!invoice) return Response.json({ error: "Fatura bulunamadı." }, { status: 404 });
  const data = { invoiceNumber: invoice.invoiceNumber, createdAt: invoice.createdAt, customerName: invoice.customer.name, customerEmail: invoice.customer.email, shipmentCode: invoice.shipment.code, productName: invoice.shipment.productName, quantity: invoice.shipment.quantity, unitPrice: invoice.shipment.unitPrice, subtotal: invoice.subtotal, taxRate: invoice.taxRate, taxAmount: invoice.taxAmount, total: invoice.total };
  const buffer = preview ? await buildInvoicePdf(data) : (await persistInvoicePdf(invoice.id, data)).buffer;
  if (!preview) await prisma.invoice.update({ where: { id }, data: { status: "PDF_CREATED", pdfPath: `storage/invoices/${invoice.id}.pdf` } });
  return new Response(new Uint8Array(buffer), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `${preview ? "inline" : "attachment"}; filename="${invoice.invoiceNumber}.pdf"`, "Cache-Control": "no-store" } });
}
