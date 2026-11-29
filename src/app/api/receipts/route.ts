import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { documentExtension, hasValidDocumentSignature, supportedDocumentMimeTypes, type SupportedDocumentMimeType } from "@/lib/image-validation";

const allowedTypes = new Set<string>(supportedDocumentMimeTypes);
const maxBytes = 8 * 1024 * 1024;

export async function POST(request: Request) {
  const form = await request.formData();
  const file = form.get("document");
  if (!(file instanceof File)) return Response.json({ error: "Belge fotoğrafı gerekli." }, { status: 400 });
  if (!allowedTypes.has(file.type)) return Response.json({ error: "Yalnızca JPEG, PNG, WEBP veya PDF kabul edilir." }, { status: 415 });
  if (!file.size || file.size > maxBytes) return Response.json({ error: "Dosya boş veya 8 MB sınırını aşıyor." }, { status: 413 });
  const buffer = Buffer.from(await file.arrayBuffer());
  if (!hasValidDocumentSignature(buffer, file.type)) return Response.json({ error: "Dosya içeriği bozuk veya MIME türüyle eşleşmiyor." }, { status: 415 });
  const count = await prisma.goodsReceipt.count();
  const code = `MK-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`;
  const extension = documentExtension(file.type as SupportedDocumentMimeType);
  const directory = path.join(process.cwd(), "storage", "receipts");
  await mkdir(directory, { recursive: true });
  const filePath = path.join(directory, `${code}.${extension}`);
  await writeFile(filePath, buffer);
  const receipt = await prisma.goodsReceipt.create({ data: { code, status: "DRAFT", documentPath: filePath, needsHumanReview: true } });
  await prisma.auditEvent.create({ data: { entity: "GOODS_RECEIPT", entityId: receipt.id, action: "DOCUMENT_UPLOADED", source: "WEB_UI", detailJson: JSON.stringify({ mimeType: file.type, size: file.size }) } });
  return Response.json({ receipt }, { status: 201 });
}
