import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TelegramUpdate } from "@/lib/telegram-api";

const mocks = vi.hoisted(() => ({
  prismaMock: { auditEvent: { create: vi.fn() } },
  getUpdates: vi.fn(),
  getFilePath: vi.fn(),
  downloadFile: vi.fn(),
  sendMessage: vi.fn(),
  processTelegramDocument: vi.fn(),
  readOffset: vi.fn(),
  writeOffset: vi.fn(),
}));
const { prismaMock, getUpdates, getFilePath, downloadFile, sendMessage, processTelegramDocument, readOffset, writeOffset } = mocks;

vi.mock("@/lib/prisma", () => ({ prisma: mocks.prismaMock }));
vi.mock("@/lib/telegram-offset", () => ({ readOffset: mocks.readOffset, writeOffset: mocks.writeOffset }));
vi.mock("@/lib/telegram-intake-service", () => ({ processTelegramDocument: mocks.processTelegramDocument, telegramWorkflowName: "test" }));
vi.mock("@/lib/telegram-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/telegram-api")>();
  return { ...actual, getUpdates: mocks.getUpdates, getFilePath: mocks.getFilePath, downloadFile: mocks.downloadFile, sendMessage: mocks.sendMessage };
});

const { POST } = await import("@/app/api/integrations/telegram/poll/route");
const { pickAttachment } = await import("@/lib/telegram-api");

const SECRET = "test-service-secret";
const USER = 111222333;
const CHAT = 444555666;

function post(headers: Record<string, string> = { "x-fabrika360-service-secret": SECRET }) {
  return POST(new Request("http://127.0.0.1:3000/api/integrations/telegram/poll", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: "{}" }));
}

function photoUpdate(updateId: number, fromId = USER, chatId = CHAT): TelegramUpdate {
  return { update_id: updateId, message: { message_id: 5, from: { id: fromId }, chat: { id: chatId }, photo: [{ file_id: "small", file_size: 100 }, { file_id: "large", file_size: 9000 }] } };
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.N8N_SERVICE_SECRET = SECRET;
  process.env.TELEGRAM_LIVE_ENABLED = "true";
  process.env.TELEGRAM_ALLOWED_USER_ID = String(USER);
  process.env.TELEGRAM_ALLOWED_CHAT_ID = String(CHAT);
  readOffset.mockResolvedValue(0);
  writeOffset.mockResolvedValue(undefined);
  prismaMock.auditEvent.create.mockResolvedValue({});
  getFilePath.mockResolvedValue({ file_path: "photos/a.jpg" });
  downloadFile.mockResolvedValue(Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]));
  sendMessage.mockResolvedValue({ message_id: 1 });
  processTelegramDocument.mockResolvedValue({ status: 200, summary: "MK-2026-0005 alındı.", body: { ok: true, receiptCode: "MK-2026-0005" } });
});

describe("Telegram yoklama kapıları", () => {
  it("imzasız isteği reddeder", async () => {
    const response = await post({});
    expect(response.status).toBe(401);
    expect(getUpdates).not.toHaveBeenCalled();
  });

  it("kanal kapalıyken Telegram'a hiç çıkmaz", async () => {
    process.env.TELEGRAM_LIVE_ENABLED = "false";
    const response = await post();
    expect(response.status).toBe(503);
    expect(getUpdates).not.toHaveBeenCalled();
  });

  it("allowlist yapılandırılmadan yoklama yapmaz", async () => {
    process.env.TELEGRAM_ALLOWED_CHAT_ID = "";
    const response = await post();
    expect(response.status).toBe(503);
    expect(getUpdates).not.toHaveBeenCalled();
  });
});

describe("Telegram yoklama akışı", () => {
  it("boş yoklamada offset'i ileri sarmaz", async () => {
    getUpdates.mockResolvedValue([]);
    const payload = await (await post()).json();
    expect(payload.polled).toBe(0);
    expect(writeOffset).not.toHaveBeenCalled();
  });

  it("fotoğrafı işler, özeti bota geri yazar ve offset'i ilerletir", async () => {
    getUpdates.mockResolvedValue([photoUpdate(9001)]);
    const payload = await (await post()).json();
    expect(processTelegramDocument).toHaveBeenCalledOnce();
    expect(sendMessage).toHaveBeenCalledWith(String(CHAT), "MK-2026-0005 alındı.");
    expect(writeOffset).toHaveBeenCalledWith(9002);
    expect(payload.processed[0]).toMatchObject({ updateId: 9001, result: "PROCESSED", receiptCode: "MK-2026-0005" });
  });

  it("izinsiz hesabın belgesini indirmeden reddeder", async () => {
    getUpdates.mockResolvedValue([photoUpdate(9002, 999999999)]);
    const payload = await (await post()).json();
    expect(downloadFile).not.toHaveBeenCalled();
    expect(processTelegramDocument).not.toHaveBeenCalled();
    expect(payload.processed[0].result).toBe("REJECTED_ALLOWLIST");
    const detail = prismaMock.auditEvent.create.mock.calls[0][0].data.detailJson;
    expect(detail).not.toContain("999999999");
  });

  it("fotoğrafsız mesajda kullanıcıyı yönlendirir ve takılmaz", async () => {
    getUpdates.mockResolvedValue([{ update_id: 9003, message: { message_id: 1, from: { id: USER }, chat: { id: CHAT }, text: "merhaba" } }]);
    const payload = await (await post()).json();
    expect(processTelegramDocument).not.toHaveBeenCalled();
    expect(payload.processed[0].result).toBe("NO_IMAGE");
    expect(writeOffset).toHaveBeenCalledWith(9004);
  });

  it("indirme patlarsa bota hata yazar ve offset yine ilerler", async () => {
    getUpdates.mockResolvedValue([photoUpdate(9004)]);
    downloadFile.mockRejectedValueOnce(new Error("Telegram dosya indirme başarısız (404)."));
    const payload = await (await post()).json();
    expect(payload.processed[0].result).toBe("FAILED");
    expect(sendMessage.mock.calls[0][1]).toContain("Belge alınamadı");
    expect(writeOffset).toHaveBeenCalledWith(9005);
  });

  it("Telegram yoklaması patlarsa offset bozulmaz", async () => {
    getUpdates.mockRejectedValue(new Error("Telegram getUpdates başarısız (401)."));
    const response = await post();
    expect(response.status).toBe(502);
    expect(writeOffset).not.toHaveBeenCalled();
  });
});

describe("ek seçimi", () => {
  it("sıkıştırılmış fotoğrafların en büyüğünü seçer", () => {
    expect(pickAttachment(photoUpdate(1))).toEqual({ fileId: "large", mimeType: "image/jpeg", compressed: true });
  });

  it("PDF irsaliyeyi kabul eder", () => {
    const update: TelegramUpdate = { update_id: 4, message: { message_id: 1, from: { id: USER }, chat: { id: CHAT }, document: { file_id: "pdf1", mime_type: "application/pdf" } } };
    expect(pickAttachment(update)).toEqual({ fileId: "pdf1", mimeType: "application/pdf", compressed: false });
  });

  it("aynı mesajda hem döküman hem önizleme fotoğrafı varsa sıkıştırmasız dökümanı seçer", () => {
    const update: TelegramUpdate = { update_id: 5, message: { message_id: 1, from: { id: USER }, chat: { id: CHAT }, document: { file_id: "pdf2", mime_type: "application/pdf" }, photo: [{ file_id: "onizleme", file_size: 500 }] } };
    expect(pickAttachment(update)?.fileId).toBe("pdf2");
  });

  it("sıkıştırmasız görsel dökümanını kabul eder", () => {
    const update: TelegramUpdate = { update_id: 2, message: { message_id: 1, from: { id: USER }, chat: { id: CHAT }, document: { file_id: "doc", mime_type: "image/png" } } };
    expect(pickAttachment(update)).toEqual({ fileId: "doc", mimeType: "image/png", compressed: false });
  });

  it("desteklenmeyen dosya türünü reddeder", () => {
    const update: TelegramUpdate = { update_id: 3, message: { message_id: 1, from: { id: USER }, chat: { id: CHAT }, document: { file_id: "doc", mime_type: "application/zip" } } };
    expect(pickAttachment(update)).toBeNull();
  });

  it("ek olmayan mesajda null döner", () => {
    expect(pickAttachment({ update_id: 6, message: { message_id: 1, from: { id: USER }, chat: { id: CHAT }, text: "merhaba" } })).toBeNull();
  });
});
