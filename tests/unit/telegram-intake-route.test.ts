import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  auditEvent: { create: vi.fn() },
  integrationExecution: { create: vi.fn(), update: vi.fn() },
  goodsReceipt: { count: vi.fn(), create: vi.fn() },
};

class VisionRunErrorMock extends Error {
  constructor(message: string, readonly status: number, readonly correlationId?: string) {
    super(message);
  }
}
const runVisionForReceipt = vi.fn();

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/vision-run", () => ({ runVisionForReceipt, VisionRunError: VisionRunErrorMock }));
vi.mock("node:fs/promises", () => ({ mkdir: vi.fn(), writeFile: vi.fn() }));

const { POST } = await import("@/app/api/integrations/telegram/intake/route");

const SECRET = "test-service-secret";
const USER = "111222333";
const CHAT = "444555666";

/** Geçerli JPEG magic byte'ı taşıyan asgari görsel. */
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(64, 7)]).toString("base64");

function body(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({ dataBase64: jpeg, mimeType: "image/jpeg", telegramUserId: USER, telegramChatId: CHAT, updateId: "9001", messageId: "42", ...overrides });
}

function post(raw: string, headers: Record<string, string> = { "x-fabrika360-service-secret": SECRET }) {
  return POST(new Request("http://127.0.0.1:3000/api/integrations/telegram/intake", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: raw }));
}

const visionOk = {
  executionId: "77",
  model: "gemini-3.5-flash",
  source: "N8N",
  extraction: {
    supplierName: "Anadolu Un", documentNumber: "IRS-2026-0815", documentDate: "2026-08-07",
    materialName: "Un", quantity: 7, unit: "kg", unitCost: 18.5, totalCost: 129.5,
    currency: "TRY", suggestedWarehouse: "Depo 1", warnings: [], needsHumanReview: false,
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  process.env.N8N_SERVICE_SECRET = SECRET;
  process.env.TELEGRAM_LIVE_ENABLED = "true";
  process.env.TELEGRAM_ALLOWED_USER_ID = USER;
  process.env.TELEGRAM_ALLOWED_CHAT_ID = CHAT;
  prismaMock.integrationExecution.create.mockResolvedValue({});
  prismaMock.integrationExecution.update.mockResolvedValue({});
  prismaMock.auditEvent.create.mockResolvedValue({});
  prismaMock.goodsReceipt.count.mockResolvedValue(4);
  prismaMock.goodsReceipt.create.mockResolvedValue({ id: "receipt-1", code: "MK-2026-0005" });
  runVisionForReceipt.mockResolvedValue(visionOk);
});

describe("Telegram intake yetkilendirme", () => {
  it("imzasız isteği reddeder", async () => {
    const response = await post(body(), {});
    expect(response.status).toBe(401);
    expect(prismaMock.goodsReceipt.create).not.toHaveBeenCalled();
  });

  it("yanlış servis secret'ını reddeder", async () => {
    const response = await post(body(), { "x-fabrika360-service-secret": "yanlis" });
    expect(response.status).toBe(401);
  });

  it("kanal kapalıyken belge kabul etmez", async () => {
    process.env.TELEGRAM_LIVE_ENABLED = "false";
    const response = await post(body());
    expect(response.status).toBe(503);
    expect(prismaMock.goodsReceipt.create).not.toHaveBeenCalled();
  });

  it("allowlist yapılandırılmadan belge kabul etmez", async () => {
    process.env.TELEGRAM_ALLOWED_USER_ID = "";
    const response = await post(body());
    expect(response.status).toBe(503);
  });
});

describe("Telegram intake allowlist", () => {
  it("izinsiz kullanıcıyı reddeder ve maskeli denetim kaydı yazar", async () => {
    const response = await post(body({ telegramUserId: "999999999" }));
    expect(response.status).toBe(403);
    expect(prismaMock.goodsReceipt.create).not.toHaveBeenCalled();
    const detail = prismaMock.auditEvent.create.mock.calls[0][0].data.detailJson;
    expect(detail).toContain("ALLOWLIST_MISMATCH");
    expect(detail).not.toContain("999999999");
  });

  it("izinsiz sohbeti reddeder", async () => {
    const response = await post(body({ telegramChatId: "888888888" }));
    expect(response.status).toBe(403);
  });
});

describe("Telegram intake replay koruması", () => {
  it("aynı update ikinci kez geldiğinde veriyi değiştirmez", async () => {
    prismaMock.integrationExecution.create.mockRejectedValueOnce(Object.assign(new Error("unique"), { code: "P2002" }));
    const response = await post(body());
    const payload = await response.json();
    expect(response.status).toBe(200);
    expect(payload.duplicate).toBe(true);
    expect(prismaMock.goodsReceipt.create).not.toHaveBeenCalled();
    expect(runVisionForReceipt).not.toHaveBeenCalled();
  });

  it("replay anahtarı update kimliğini taşır ama chat kimliğini açık yazmaz", async () => {
    await post(body());
    const correlationId = prismaMock.integrationExecution.create.mock.calls[0][0].data.correlationId;
    expect(correlationId).toContain(":9001");
    expect(correlationId).not.toContain(CHAT);
  });
});

describe("Telegram intake görsel doğrulama", () => {
  it("MIME türüyle eşleşmeyen içeriği reddeder", async () => {
    const response = await post(body({ dataBase64: Buffer.from("bu bir jpeg degil").toString("base64") }));
    expect(response.status).toBe(415);
    expect(prismaMock.goodsReceipt.create).not.toHaveBeenCalled();
  });

  it("boş dosyayı reddeder", async () => {
    const response = await post(body({ dataBase64: "" }));
    expect(response.status).toBe(422);
  });

  it("8 MB üstünü reddeder", async () => {
    const response = await post(body({ dataBase64: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(9 * 1024 * 1024)]).toString("base64") }));
    expect(response.status).toBe(413);
  });
});

describe("Telegram intake sahte başarı üretmez", () => {
  it("Vision patlarsa başarı raporlamaz ama kaydı korur", async () => {
    runVisionForReceipt.mockRejectedValueOnce(new VisionRunErrorMock("Gemini boş yanıt verdi.", 422, "corr"));
    const response = await post(body());
    const payload = await response.json();
    expect(response.status).toBe(422);
    expect(payload.ok).toBe(false);
    expect(payload.receiptCode).toBe("MK-2026-0005");
    expect(payload.summary).toContain("okunamadı");
    expect(prismaMock.integrationExecution.update.mock.calls.at(-1)?.[0].data.outcome).toBe("FAILED");
  });

  it("başarılı okumada gerçek model ve execution kimliğini döndürür", async () => {
    const response = await post(body());
    const payload = await response.json();
    expect(response.status).toBe(200);
    expect(payload.ok).toBe(true);
    expect(payload.receiptCode).toBe("MK-2026-0005");
    expect(payload.model).toBe("gemini-3.5-flash");
    expect(payload.executionId).toBe("77");
    expect(payload.summary).toContain("Anadolu Un");
    expect(prismaMock.integrationExecution.update.mock.calls.at(-1)?.[0].data.outcome).toBe("SUCCESS");
  });

  it("belge kaydına maskeli Telegram kimliği yazar, açık kimlik yazmaz", async () => {
    await post(body());
    const detail = prismaMock.auditEvent.create.mock.calls[0][0].data.detailJson;
    expect(detail).toContain("tg:");
    expect(detail).not.toContain(USER);
    expect(detail).not.toContain(CHAT);
  });
});
