import { describe, expect, it, vi } from "vitest";
import { maskEmail, maskPhone, phoneHash, signPayload, verifySignedPayload } from "@/lib/security";

describe("entegrasyon güvenliği", () => {
  it("geçerli HMAC imzasını kabul eder", () => {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const body = JSON.stringify({ receiptCode: "MK-2026-0001", action: "ONAY" });
    const secret = "test-secret";
    expect(verifySignedPayload(body, timestamp, signPayload(body, timestamp, secret), secret)).toBe(true);
  });

  it("değiştirilmiş gövdeyi ve eski timestamp'i reddeder", () => {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = signPayload("orijinal", timestamp, "test-secret");
    expect(verifySignedPayload("değişti", timestamp, signature, "test-secret")).toBe(false);

    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-07T12:00:00Z"));
    const oldTimestamp = String(Math.floor(new Date("2026-08-07T11:50:00Z").getTime() / 1000));
    expect(verifySignedPayload("gövde", oldTimestamp, signPayload("gövde", oldTimestamp, "test-secret"), "test-secret")).toBe(false);
    vi.useRealTimers();
  });

  it("kişisel bilgileri kanıt kayıtları için maskeler", () => {
    expect(maskEmail("demo@example.com")).toBe("de***@example.com");
    expect(maskPhone("+90 555 123 45 67")).toBe("***4567");
    expect(phoneHash("+90 555 123 45 67")).toBe(phoneHash("905551234567"));
  });
});
