import PDFDocument from "pdfkit";
import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";

type InvoicePdfData = {
  invoiceNumber: string;
  createdAt: Date;
  customerName: string;
  customerEmail: string;
  shipmentCode: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  total: number;
};

function money(value: number) {
  return `${new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} TL`;
}

export async function buildInvoicePdf(data: InvoicePdfData) {
  const doc = new PDFDocument({ size: "A4", margin: 48, info: { Title: `${data.invoiceNumber} Demo Fatura`, Author: "Fabrika360 Demo" } });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
  const completed = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const embeddedFont = path.join(process.cwd(), "node_modules", "next", "dist", "compiled", "@vercel", "og", "Geist-Regular.ttf");
  doc.registerFont("FabrikaSans", embeddedFont);

  doc.rect(0, 0, 595.28, 842).fill("#f6f7f3");
  doc.roundedRect(36, 32, 523, 778, 18).fill("#ffffff");
  doc.save();
  doc.font("FabrikaSans").fontSize(34).fillColor("#132a26").fillOpacity(0.045);
  doc.rotate(-32, { origin: [297, 421] }).text("DEMO FATURA - MALİ BELGE DEĞİLDİR", 58, 395, { width: 480, align: "center" });
  doc.restore();
  doc.roundedRect(48, 44, 499, 94, 14).fill("#132a26");
  doc.font("FabrikaSans").fontSize(26).fillColor("#ffffff").text("FABRİKA360", 68, 68);
  doc.fontSize(10).fillColor("#a8cbbf").text("Üretim Operasyon Platformu", 69, 101);
  doc.fontSize(18).fillColor("#d7ff6e").text("DEMO FATURA", 360, 66, { width: 160, align: "right" });
  doc.fontSize(8).fillColor("#ffffff").text("MALİ BELGE DEĞİLDİR", 360, 98, { width: 160, align: "right" });

  doc.font("FabrikaSans").fontSize(11).fillColor("#15201d").text("FATURA BİLGİLERİ", 64, 164);
  doc.fontSize(9).fillColor("#61706b");
  doc.text(`Fatura No: ${data.invoiceNumber}`, 64, 187);
  doc.text(`Tarih: ${new Intl.DateTimeFormat("tr-TR", { dateStyle: "long" }).format(data.createdAt)}`, 64, 204);
  doc.text(`Sevkiyat: ${data.shipmentCode}`, 64, 221);
  doc.fontSize(11).fillColor("#15201d").text("ALICI", 335, 164);
  doc.fontSize(9).fillColor("#61706b");
  doc.text(data.customerName, 335, 187, { width: 190 });
  doc.text(data.customerEmail, 335, 204, { width: 190 });

  const tableTop = 278;
  doc.roundedRect(64, tableTop, 467, 34, 8).fill("#eef1e9");
  doc.fontSize(9).fillColor("#41504b");
  doc.text("ÜRÜN", 78, tableTop + 12);
  doc.text("MİKTAR", 314, tableTop + 12, { width: 60, align: "right" });
  doc.text("BİRİM", 382, tableTop + 12, { width: 60, align: "right" });
  doc.text("TOPLAM", 450, tableTop + 12, { width: 68, align: "right" });
  doc.fontSize(10).fillColor("#15201d");
  doc.text(data.productName, 78, tableTop + 58);
  doc.text(`${data.quantity} adet`, 314, tableTop + 58, { width: 60, align: "right" });
  doc.text(money(data.unitPrice), 382, tableTop + 58, { width: 60, align: "right" });
  doc.text(money(data.subtotal), 450, tableTop + 58, { width: 68, align: "right" });
  doc.moveTo(64, tableTop + 88).lineTo(531, tableTop + 88).strokeColor("#dfe4dc").stroke();

  const totalsTop = 425;
  doc.fontSize(9).fillColor("#61706b");
  doc.text("Ara toplam", 350, totalsTop, { width: 90, align: "right" });
  doc.text(money(data.subtotal), 450, totalsTop, { width: 68, align: "right" });
  doc.text(`Demo vergi (%${data.taxRate})`, 350, totalsTop + 24, { width: 90, align: "right" });
  doc.text(money(data.taxAmount), 450, totalsTop + 24, { width: 68, align: "right" });
  doc.roundedRect(335, totalsTop + 54, 196, 46, 10).fill("#d7ff6e");
  doc.fontSize(10).fillColor("#132a26").text("GENEL TOPLAM", 350, totalsTop + 72);
  doc.fontSize(11).text(money(data.total), 425, totalsTop + 69, { width: 93, align: "right", lineBreak: false });

  doc.roundedRect(64, 590, 467, 92, 12).fill("#fff7dc");
  doc.fontSize(10).fillColor("#7b5b00").text("DEMO UYARISI", 82, 612);
  doc.fontSize(9).fillColor("#725f25").text("Bu belge Fabrika360 entegrasyon demosu için üretilmiştir. Hukuken geçerli fatura, e-Fatura veya e-Arşiv belgesi değildir. E-posta teslimi yalnız provider message ID ve gelen kutusu kontrolüyle doğrulanır.", 82, 634, { width: 420, lineGap: 4 });
  doc.fontSize(8).fillColor("#8a9692").text("n8n ile otomatik üretilen demo belge - Fabrika360", 64, 754, { width: 467, align: "center" });
  doc.end();
  return completed;
}

export async function persistInvoicePdf(invoiceId: string, data: InvoicePdfData) {
  const buffer = await buildInvoicePdf(data);
  const directory = path.join(process.cwd(), "storage", "invoices");
  await mkdir(directory, { recursive: true });
  const filePath = path.join(directory, `${invoiceId}.pdf`);
  await writeFile(filePath, buffer);
  return { buffer, filePath };
}
