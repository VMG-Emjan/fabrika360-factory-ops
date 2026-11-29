import { describe, expect, it } from "vitest";
import { documentExtension, hasValidDocumentSignature, hasValidImageSignature } from "@/lib/image-validation";

describe("belge görseli imza doğrulaması", () => {
  it("geçerli PNG, JPEG ve WEBP imzalarını kabul eder", () => {
    expect(hasValidImageSignature(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "image/png")).toBe(true);
    expect(hasValidImageSignature(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg")).toBe(true);
    expect(hasValidImageSignature(Buffer.from("RIFF0000WEBP", "ascii"), "image/webp")).toBe(true);
  });

  it("MIME etiketi doğru olsa bile bozuk içeriği reddeder", () => {
    expect(hasValidImageSignature(Buffer.from("not-an-image"), "image/png")).toBe(false);
  });
});

describe("PDF belge imza doğrulaması", () => {
  it("geçerli PDF imzasını kabul eder", () => {
    expect(hasValidDocumentSignature(Buffer.from("%PDF-1.7 govde", "ascii"), "application/pdf")).toBe(true);
  });

  it("PDF etiketli ama PDF olmayan içeriği reddeder", () => {
    expect(hasValidDocumentSignature(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), "application/pdf")).toBe(false);
  });

  it("görsel türlerini eskisi gibi doğrular", () => {
    expect(hasValidDocumentSignature(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg")).toBe(true);
    expect(hasValidDocumentSignature(Buffer.from("not-an-image"), "image/png")).toBe(false);
  });

  it("dosya uzantısını MIME türünden türetir", () => {
    expect(documentExtension("application/pdf")).toBe("pdf");
    expect(documentExtension("image/png")).toBe("png");
    expect(documentExtension("image/webp")).toBe("webp");
    expect(documentExtension("image/jpeg")).toBe("jpg");
  });
});
