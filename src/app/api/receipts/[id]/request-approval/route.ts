import { addHours } from "@/lib/time";
import { prisma } from "@/lib/prisma";
import { phoneHash } from "@/lib/security";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const receipt = await prisma.goodsReceipt.findUnique({ where: { id }, include: { material: true, warehouse: true } });
  if (!receipt) return Response.json({ error: "Mal kabul kaydı bulunamadı." }, { status: 404 });
  if (!receipt.material || !receipt.warehouse || !receipt.quantity || !receipt.unit) return Response.json({ error: "Malzeme, depo, miktar ve birim onaydan önce tamamlanmalı." }, { status: 422 });
  if (receipt.status === "STOCK_POSTED") return Response.json({ error: "Kayıt zaten stoğa işlendi." }, { status: 409 });
  const allowedPhone = process.env.WHATSAPP_ALLOWED_PHONE || "";
  const approvalCode = `${receipt.code}-V${receipt.version}`;
  const approval = await prisma.approvalRequest.upsert({
    where: { code: approvalCode },
    create: { goodsReceiptId: receipt.id, code: approvalCode, expectedVersion: receipt.version, phoneHash: allowedPhone ? phoneHash(allowedPhone) : null, expiresAt: addHours(new Date(), 24), provider: allowedPhone ? "META_CLOUD" : "NOT_CONFIGURED" },
    update: { status: "PENDING", expectedVersion: receipt.version, expiresAt: addHours(new Date(), 24) },
  });
  await prisma.goodsReceipt.update({ where: { id }, data: { status: `APPROVAL_PENDING_V${receipt.version}` } });

  const payload = {
    approvalRequestId: approval.id,
    receiptId: receipt.id,
    receiptCode: receipt.code,
    version: receipt.version,
    phone: allowedPhone,
    supplierName: receipt.supplierName,
    materialName: receipt.material.name,
    quantity: receipt.quantity,
    unit: receipt.unit,
    warehouse: receipt.warehouse.name,
    unitCost: receipt.unitCost,
  };
  let delivery: { delivered: boolean; detail: string; executionId?: string } = { delivered: false, detail: "WhatsApp numarası henüz yapılandırılmadı." };
  if (allowedPhone) {
    try {
      const response = await fetch(process.env.N8N_APPROVAL_WEBHOOK_URL || "", { method: "POST", headers: { "Content-Type": "application/json", "x-fabrika360-service-secret": process.env.N8N_SERVICE_SECRET || "" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(30_000) });
      const result = await response.json().catch(() => ({})) as { executionId?: string; messageId?: string; error?: string };
      if (!response.ok) throw new Error(result.error || `n8n ${response.status}`);
      delivery = { delivered: true, detail: result.messageId || "Mesaj n8n tarafından kabul edildi.", executionId: result.executionId };
    } catch (error) {
      delivery = { delivered: false, detail: error instanceof Error ? error.message : "n8n WhatsApp gönderimi başarısız." };
    }
  }
  await prisma.auditEvent.create({ data: { entity: "APPROVAL_REQUEST", entityId: approval.id, action: delivery.delivered ? "WHATSAPP_SENT" : "WHATSAPP_PENDING", source: "N8N", detailJson: JSON.stringify(delivery) } });
  return Response.json({ approval, delivery, messagePreview: `MAL KABUL KONTROLÜ\nKod: ${receipt.code}\nSürüm: V${receipt.version}\nHammadde: ${receipt.material.name}\nMiktar: ${receipt.quantity} ${receipt.unit}\nDepo: ${receipt.warehouse.name}\n\nONAY ${receipt.code} V${receipt.version}` });
}
