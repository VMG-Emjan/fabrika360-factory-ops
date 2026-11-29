import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isIntegrationAuthorized } from "@/lib/integration-auth";

const schema = z.object({ invoiceId: z.string(), status: z.enum(["SENT", "FAILED"]), messageId: z.string().optional(), executionId: z.string().optional(), errorCode: z.string().optional(), errorMessage: z.string().optional() });

export async function POST(request: Request) {
  const raw = await request.text();
  if (!isIntegrationAuthorized(request, raw)) return Response.json({ error: "Yetkisiz callback." }, { status: 401 });
  try {
    const input = schema.parse(JSON.parse(raw));
    const delivery = await prisma.invoiceDelivery.findFirst({ where: { invoiceId: input.invoiceId }, orderBy: { createdAt: "desc" } });
    if (!delivery) return Response.json({ error: "Gönderim kaydı bulunamadı." }, { status: 404 });
    if (delivery.status === input.status && input.messageId && delivery.messageId === input.messageId) {
      return Response.json({ ok: true, duplicate: true });
    }
    await prisma.$transaction([
      prisma.invoiceDelivery.update({ where: { id: delivery.id }, data: { status: input.status, messageId: input.messageId, n8nExecutionId: input.executionId, errorCode: input.errorCode, errorMessage: input.errorMessage, sentAt: input.status === "SENT" ? new Date() : null } }),
      prisma.invoice.update({ where: { id: input.invoiceId }, data: { status: input.status === "SENT" ? "EMAIL_SENT" : "EMAIL_FAILED" } }),
      prisma.auditEvent.create({ data: { entity: "INVOICE", entityId: input.invoiceId, action: input.status === "SENT" ? "EMAIL_SENT" : "EMAIL_FAILED", source: "N8N", detailJson: JSON.stringify({ messageId: input.messageId, executionId: input.executionId, errorCode: input.errorCode }) } }),
    ]);
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Callback işlenemedi." }, { status: 422 });
  }
}
