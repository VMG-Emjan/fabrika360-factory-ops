import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isIntegrationAuthorized } from "@/lib/integration-auth";
import { maskPhone, phoneHash } from "@/lib/security";
import { analyzeCorrectionWithGemini } from "@/lib/gemini";
import { parseExactCorrection, parseSimpleTurkishCorrection } from "@/lib/corrections";
import { applyReceiptChanges, postReceiptToStock, receiptValues } from "@/lib/receipt-workflow";

const callbackSchema = z.object({
  providerMessageId: z.string().min(1),
  phone: z.string().min(3),
  text: z.string().min(1),
  receiptCode: z.string().optional(),
});

function parseCommand(text: string) {
  const normalized = text.trim();
  const command = normalized.match(/^(ONAY|RED|UYGULA|VAZGEÇ)\s+(MK-\d{4}-\d{4})(?:-V\d+)?\s+V(\d+)$/iu);
  if (!command) return null;
  return { action: command[1].toLocaleUpperCase("tr-TR"), receiptCode: command[2], version: Number(command[3]) };
}

export async function POST(request: Request) {
  const raw = await request.text();
  const localTest = request.headers.get("x-fabrika360-local-test") === "true" && process.env.ALLOW_LOCAL_TEST_CALLBACKS === "true";
  if (!localTest && !isIntegrationAuthorized(request, raw)) return Response.json({ error: "Yetkisiz callback." }, { status: 401 });
  try {
    const input = callbackSchema.parse(JSON.parse(raw));
    const allowedPhone = process.env.WHATSAPP_ALLOWED_PHONE || "";
    if (!localTest && !allowedPhone) return Response.json({ error: "WHATSAPP_ALLOWED_PHONE yapılandırılmadan gerçek callback kabul edilmez." }, { status: 503 });
    if (!localTest && phoneHash(input.phone) !== phoneHash(allowedPhone)) return Response.json({ error: "Bu telefon onay yetkisine sahip değil." }, { status: 403 });
    const duplicate = await prisma.approvalEvent.findUnique({ where: { providerMessageId: input.providerMessageId } });
    if (duplicate) return Response.json({ ok: true, duplicate: true, replyText: "Bu mesaj daha önce işlendi." });

    const parsedCommand = parseCommand(input.text);
    const inferredCode = parsedCommand?.receiptCode || input.receiptCode;
    const receipt = inferredCode ? await prisma.goodsReceipt.findUnique({ where: { code: inferredCode }, include: { material: true, warehouse: true, approvalRequests: { where: { status: "PENDING" }, orderBy: { createdAt: "desc" }, take: 1 } } }) : await prisma.goodsReceipt.findFirst({ where: { status: { startsWith: "APPROVAL_PENDING" } }, include: { material: true, warehouse: true, approvalRequests: { where: { status: "PENDING" }, orderBy: { createdAt: "desc" }, take: 1 } }, orderBy: { updatedAt: "desc" } });
    if (!receipt || !receipt.approvalRequests[0]) return Response.json({ error: "Bekleyen mal kabul onayı bulunamadı." }, { status: 404 });
    const approval = receipt.approvalRequests[0];
    const masked = maskPhone(input.phone);

    await prisma.approvalEvent.create({ data: { approvalRequestId: approval.id, providerMessageId: input.providerMessageId, maskedPhone: masked, rawText: input.text, normalizedAction: parsedCommand?.action || (input.text.trim().toLocaleUpperCase("tr-TR").startsWith("DÜZELT") ? "CORRECTION" : "NATURAL_CORRECTION") } });

    if (parsedCommand?.action === "ONAY") {
      const posted = await postReceiptToStock({ receiptId: receipt.id, expectedVersion: parsedCommand.version, approvalRequestId: approval.id, source: localTest ? "LOCAL_TEST" : "WHATSAPP" });
      return Response.json({ ok: true, duplicate: posted.duplicate, action: "APPROVED", replyText: posted.duplicate ? "Bu kayıt daha önce stoğa işlendi." : `${receipt.code} V${receipt.version} onaylandı ve ${receipt.quantity} ${receipt.unit} stoğa işlendi.` });
    }
    if (parsedCommand?.action === "RED") {
      if (parsedCommand.version !== receipt.version) throw new Error(`Eski sürüm reddi kabul edilmedi. Güncel sürüm V${receipt.version}.`);
      await prisma.$transaction([
        prisma.goodsReceipt.update({ where: { id: receipt.id }, data: { status: "REJECTED" } }),
        prisma.approvalRequest.update({ where: { id: approval.id }, data: { status: "REJECTED" } }),
        prisma.auditEvent.create({ data: { entity: "GOODS_RECEIPT", entityId: receipt.id, action: "REJECTED", source: localTest ? "LOCAL_TEST" : "WHATSAPP", detailJson: JSON.stringify({ version: receipt.version }) } }),
      ]);
      return Response.json({ ok: true, action: "REJECTED", replyText: `${receipt.code} reddedildi; stok değişmedi.` });
    }
    if (parsedCommand?.action === "UYGULA") {
      if (parsedCommand.version !== receipt.version) throw new Error(`Düzeltme eski sürüme ait. Güncel sürüm V${receipt.version}.`);
      const proposal = await prisma.correctionProposal.findFirst({ where: { approvalRequestId: approval.id, expectedVersion: receipt.version, status: "PROPOSED" }, orderBy: { createdAt: "desc" } });
      if (!proposal) throw new Error("Uygulanacak düzeltme önerisi bulunamadı.");
      const payload = JSON.parse(proposal.changesJson) as Array<{ field: Parameters<typeof applyReceiptChanges>[0]["changes"][number]["field"]; oldValue: string | number | null; newValue: string | number | null }>;
      const updated = await applyReceiptChanges({ receiptId: receipt.id, expectedVersion: receipt.version, changes: payload, source: "NATURAL_LANGUAGE", providerMessageId: input.providerMessageId, maskedPhone: masked, model: proposal.model || undefined });
      await prisma.correctionProposal.update({ where: { id: proposal.id }, data: { status: "APPLIED", appliedAt: new Date() } });
      return Response.json({ ok: true, action: "CORRECTION_APPLIED", version: updated.version, replyText: `Düzeltme uygulandı. ${receipt.code} yeni sürüm V${updated.version}. Stoğa işlemek için: ONAY ${receipt.code} V${updated.version}` });
    }
    if (parsedCommand?.action === "VAZGEÇ") {
      await prisma.correctionProposal.updateMany({ where: { approvalRequestId: approval.id, status: "PROPOSED" }, data: { status: "CANCELLED" } });
      await prisma.goodsReceipt.update({ where: { id: receipt.id }, data: { status: `APPROVAL_PENDING_V${receipt.version}` } });
      return Response.json({ ok: true, action: "CORRECTION_CANCELLED", replyText: `Düzeltme iptal edildi. Mevcut sürüm V${receipt.version}.` });
    }

    const exact = parseExactCorrection(input.text);
    if (exact) {
      const updated = await applyReceiptChanges({ receiptId: receipt.id, expectedVersion: receipt.version, changes: exact, source: "COMMAND", providerMessageId: input.providerMessageId, maskedPhone: masked });
      return Response.json({ ok: true, action: "CORRECTION_APPLIED", version: updated.version, replyText: `Düzeltme uygulandı. Yeni sürüm V${updated.version}. Onaylamak için: ONAY ${receipt.code} V${updated.version}` });
    }

    const simple = parseSimpleTurkishCorrection(input.text);
    let proposal: { changes: Array<{ field: keyof ReturnType<typeof receiptValues>; oldValue?: string | number | null; newValue: string | number | null }>; ambiguous: boolean; clarificationQuestion: string | null };
    let model: string | undefined;
    const current = receiptValues(receipt);
    if (simple) {
      proposal = { changes: simple.map((change) => ({ ...change, oldValue: "oldValue" in change ? change.oldValue : current[change.field] })), ambiguous: false, clarificationQuestion: null };
    } else {
      const gemini = await analyzeCorrectionWithGemini({ message: input.text, receiptCode: receipt.code, expectedVersion: receipt.version, currentValues: current });
      proposal = gemini.proposal;
      model = gemini.model;
    }
    if (proposal.ambiguous || !proposal.changes.length) {
      return Response.json({ ok: true, action: "CLARIFICATION_REQUIRED", replyText: proposal.clarificationQuestion || "Hangi alanı değiştirmek istediğinizi belirtin. Örnek: DÜZELT miktar=7 kg" });
    }
    const stored = await prisma.correctionProposal.create({ data: { approvalRequestId: approval.id, expectedVersion: receipt.version, changesJson: JSON.stringify(proposal.changes), ambiguous: false, source: simple ? "NATURAL_PATTERN" : "NATURAL_LANGUAGE", model } });
    await prisma.goodsReceipt.update({ where: { id: receipt.id }, data: { status: "CORRECTION_PROPOSED" } });
    const diff = proposal.changes.map((change) => `${change.field}: ${change.oldValue ?? "boş"} → ${change.newValue}`).join("\n");
    return Response.json({ ok: true, action: "CORRECTION_PROPOSED", proposalId: stored.id, replyText: `ÖNERİLEN DÜZELTME\n${diff}\n\nUygulamak için: UYGULA ${receipt.code} V${receipt.version}\nİptal: VAZGEÇ ${receipt.code} V${receipt.version}` });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Callback işlenemedi." }, { status: 422 });
  }
}
