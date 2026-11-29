import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { maskEmail } from "@/lib/security";
import { persistInvoicePdf } from "@/lib/pdf";
import { resolveInvoiceRecipient } from "@/lib/invoice-recipient";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const invoice = await prisma.invoice.findUnique({ where: { id }, include: { customer: true, shipment: true, deliveries: { where: { status: "SENT" } } } });
  if (!invoice) return Response.json({ error: "Fatura bulunamadı." }, { status: 404 });
  if (invoice.deliveries.length) return Response.json({ error: "Bu fatura daha önce gönderildi." }, { status: 409 });
  // Alıcı müşteri kaydından gelir; izin listesi dışına gönderim yapılmaz.
  const decision = resolveInvoiceRecipient(invoice.customer.email);
  const recipient = decision.allowed ? decision.email : "";
  const liveEnabled = process.env.LIVE_EMAIL_ENABLED === "true";
  let filePath: string;
  try {
    ({ filePath } = await persistInvoicePdf(invoice.id, { invoiceNumber: invoice.invoiceNumber, createdAt: invoice.createdAt, customerName: invoice.customer.name, customerEmail: invoice.customer.email, shipmentCode: invoice.shipment.code, productName: invoice.shipment.productName, quantity: invoice.shipment.quantity, unitPrice: invoice.shipment.unitPrice, subtotal: invoice.subtotal, taxRate: invoice.taxRate, taxAmount: invoice.taxAmount, total: invoice.total }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "PDF üretilemedi.";
    await prisma.auditEvent.create({ data: { entity: "INVOICE", entityId: id, action: "PDF_FAILED", source: "NEXTJS", detailJson: JSON.stringify({ error: message }) } });
    return Response.json({ error: message }, { status: 500 });
  }
  await prisma.invoice.update({ where: { id }, data: { status: "PDF_CREATED", pdfPath: filePath } });
  const delivery = await prisma.invoiceDelivery.create({ data: { invoiceId: id, recipientMasked: decision.masked, status: liveEnabled && recipient ? "QUEUED" : "DRY_RUN" } });
  if (!liveEnabled || !recipient) {
    const reason = decision.blockReason ?? "LIVE_EMAIL_ENABLED kapalı.";
    await prisma.auditEvent.create({ data: { entity: "INVOICE", entityId: id, action: "EMAIL_DRY_RUN", source: "WEB_UI", detailJson: JSON.stringify({ pdfPath: filePath, recipientAllowed: decision.allowed, reason }) } });
    return Response.json({ delivery, dryRun: true, pdfPath: filePath, warning: `PDF üretildi, e-posta gönderilmedi. Sebep: ${reason}` });
  }
  const correlationId = randomUUID();
  // n8n bu adresleri kendi tarafından çağırır. Docker içinde host.docker.internal,
  // aynı makinede native kurulumda 127.0.0.1 gerekir; ikisi de APP_BASE_URL ile verilir.
  const appBaseUrl = (process.env.APP_BASE_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
  try {
    const response = await fetch(process.env.N8N_INVOICE_WEBHOOK_URL || "", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-fabrika360-service-secret": process.env.N8N_SERVICE_SECRET || "" },
      body: JSON.stringify({ invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, correlationId, recipient, pdfUrl: `${appBaseUrl}/api/invoices/${invoice.id}/pdf`, callbackUrl: `${appBaseUrl}/api/integrations/n8n/invoice-callback` }),
      signal: AbortSignal.timeout(45_000),
    });
    const rawBody = await response.text();
    let result: { sent?: boolean; messageId?: string; executionId?: string; error?: string } = {};
    if (rawBody.trim()) {
      try {
        result = JSON.parse(rawBody) as typeof result;
      } catch {
        throw new Error(`n8n geçersiz yanıt gövdesi döndürdü: ${rawBody.slice(0, 200)}`);
      }
    }
    if (!response.ok) throw new Error(result.error || `n8n ${response.status}`);
    // n8n responseMode=responseNode iken workflow ortada patlarsa HTTP 200 + boş gövde döner.
    // HTTP 200 tek başına gönderim kanıtı değildir; sent=true ve gerçek provider message ID şarttır.
    if (result.sent !== true) throw new Error(result.error || "n8n gönderim onayı vermedi (sent != true).");
    if (!result.messageId) throw new Error("Gmail message ID alınamadı; gönderim kanıtsız sayıldı.");
    const n8nExecutionId = result.executionId ? String(result.executionId) : undefined;
    await prisma.invoiceDelivery.update({ where: { id: delivery.id }, data: { status: "SENT", messageId: result.messageId, n8nExecutionId, sentAt: new Date() } });
    await prisma.invoice.update({ where: { id }, data: { status: "EMAIL_SENT" } });
    await prisma.integrationExecution.create({ data: { correlationId, workflowName: "Fabrika360 — 03 Demo Fatura E-posta", provider: "N8N_GMAIL", outcome: "SUCCESS", n8nExecutionId, finishedAt: new Date(), detailJson: JSON.stringify({ recipient: maskEmail(recipient) }) } });
    return Response.json({ sent: true, messageId: result.messageId, executionId: n8nExecutionId });
  } catch (error) {
    await prisma.invoiceDelivery.update({ where: { id: delivery.id }, data: { status: "FAILED", errorMessage: error instanceof Error ? error.message : "Gönderim başarısız." } });
    await prisma.invoice.update({ where: { id }, data: { status: "EMAIL_FAILED" } });
    await prisma.integrationExecution.create({ data: { correlationId, workflowName: "Fabrika360 — 03 Demo Fatura E-posta", provider: "N8N_GMAIL", outcome: "FAILED", finishedAt: new Date(), detailJson: JSON.stringify({ error: error instanceof Error ? error.message : "unknown" }) } });
    return Response.json({ error: error instanceof Error ? error.message : "E-posta gönderilemedi." }, { status: 502 });
  }
}
