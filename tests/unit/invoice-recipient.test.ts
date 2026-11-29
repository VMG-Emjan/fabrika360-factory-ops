import { beforeEach, describe, expect, it } from "vitest";
import { allowedRecipients, resolveInvoiceRecipient } from "@/lib/invoice-recipient";

beforeEach(() => {
  process.env.DEMO_RECIPIENT_EMAIL = "demo.alici@ornek.com";
});

describe("fatura alıcı izin listesi", () => {
  it("izin listesindeki müşteri adresine gönderime izin verir", () => {
    const decision = resolveInvoiceRecipient("demo.alici@ornek.com");
    expect(decision.allowed).toBe(true);
    expect(decision.blockReason).toBeNull();
    expect(decision.masked).toBe("de***@ornek.com");
  });

  it("büyük/küçük harf farkını eşleşme saymaya devam eder", () => {
    expect(resolveInvoiceRecipient("Demo.Alici@Ornek.com").allowed).toBe(true);
  });

  it("izin listesi dışındaki adrese gönderimi engeller", () => {
    const decision = resolveInvoiceRecipient("baskasi@rakip.com");
    expect(decision.allowed).toBe(false);
    expect(decision.blockReason).toContain("izin listesinde değil");
  });

  it("engel gerekçesinde ham adres taşımaz", () => {
    const decision = resolveInvoiceRecipient("gizli.kullanici@rakip.com");
    expect(decision.blockReason).not.toContain("gizli.kullanici");
    expect(decision.blockReason).toContain("gi***@rakip.com");
  });

  it("birden fazla izinli adresi virgülle okur", () => {
    process.env.DEMO_RECIPIENT_EMAIL = "bir@ornek.com, iki@ornek.com";
    expect(allowedRecipients()).toEqual(["bir@ornek.com", "iki@ornek.com"]);
    expect(resolveInvoiceRecipient("iki@ornek.com").allowed).toBe(true);
  });

  it("izin listesi boşken hiçbir adrese izin vermez", () => {
    process.env.DEMO_RECIPIENT_EMAIL = "";
    const decision = resolveInvoiceRecipient("demo.alici@ornek.com");
    expect(decision.configured).toBe(false);
    expect(decision.allowed).toBe(false);
  });

  it("müşteri kaydında e-posta yoksa gerekçesini söyler", () => {
    const decision = resolveInvoiceRecipient(null);
    expect(decision.allowed).toBe(false);
    expect(decision.blockReason).toBe("Müşteri kaydında e-posta adresi yok.");
  });
});
