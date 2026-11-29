import { maskEmail } from "@/lib/security";

/**
 * Fatura alıcısı müşteri kaydından gelir; DEMO_RECIPIENT_EMAIL artık "alıcı" değil
 * "gönderime izin verilen adres(ler)" anlamına gelir. Bu kapı olmadan arayüzden müşteri
 * e-postası değiştirilerek rastgele adrese posta atılabilirdi.
 */
export function allowedRecipients() {
  return (process.env.DEMO_RECIPIENT_EMAIL || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
}

export type RecipientDecision = {
  email: string;
  masked: string;
  configured: boolean;
  allowed: boolean;
  blockReason: string | null;
};

export function resolveInvoiceRecipient(customerEmail: string | null | undefined): RecipientDecision {
  const email = (customerEmail || "").trim();
  const allowlist = allowedRecipients();
  const configured = allowlist.length > 0;
  const allowed = configured && Boolean(email) && allowlist.includes(email.toLocaleLowerCase("en-US"));
  let blockReason: string | null = null;
  if (!email) blockReason = "Müşteri kaydında e-posta adresi yok.";
  else if (!configured) blockReason = "İzin verilen alıcı yapılandırılmadı (DEMO_RECIPIENT_EMAIL boş).";
  else if (!allowed) blockReason = `Müşteri e-postası izin listesinde değil: ${maskEmail(email)}`;
  return { email, masked: email ? maskEmail(email) : "yok", configured, allowed, blockReason };
}
