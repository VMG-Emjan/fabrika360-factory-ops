const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const pdfSignature = Buffer.from("%PDF-", "ascii");

/**
 * Mal kabul belgesi olarak kabul edilen türler. PDF, Telegram'ın fotoğraf
 * sıkıştırmasından etkilenmediği için küçük puntolu irsaliyelerde daha güvenilirdir.
 */
export const supportedDocumentMimeTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export type SupportedDocumentMimeType = (typeof supportedDocumentMimeTypes)[number];

export function hasValidDocumentSignature(buffer: Buffer, mimeType: string) {
  if (mimeType === "application/pdf") return buffer.subarray(0, 5).equals(pdfSignature);
  return hasValidImageSignature(buffer, mimeType);
}

export function documentExtension(mimeType: SupportedDocumentMimeType) {
  return mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : mimeType === "application/pdf" ? "pdf" : "jpg";
}

export function hasValidImageSignature(buffer: Buffer, mimeType: string) {
  if (mimeType === "image/png") return buffer.subarray(0, 8).equals(pngSignature);
  if (mimeType === "image/jpeg") return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimeType === "image/webp") {
    return buffer.length >= 12 && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP";
  }
  return false;
}
