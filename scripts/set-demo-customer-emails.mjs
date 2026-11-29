/**
 * Demo müşteri kayıtlarının e-posta adresini, izin listesindeki ilk adrese eşitler.
 *
 * Adres .env içindeki DEMO_RECIPIENT_EMAIL'den okunur; koda yazılmaz, terminale
 * yalnız maskeli hâli basılır. Böylece gerçek adres git geçmişine, log'a veya
 * rapora düşmez.
 *
 * Kullanım: node scripts/set-demo-customer-emails.mjs
 */
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

function readEnv(key) {
  const line = readFileSync(".env", "utf8")
    .split(/\r?\n/)
    .find((row) => row.trim().startsWith(`${key}=`));
  return line ? line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "") : "";
}

function mask(value) {
  const [local, domain] = value.split("@");
  return local && domain ? `${local.slice(0, 2)}***@${domain}` : "***";
}

const target = readEnv("DEMO_RECIPIENT_EMAIL").split(",")[0]?.trim();
if (!target) {
  console.error("DEMO_RECIPIENT_EMAIL boş. Müşteri e-postaları değiştirilmedi.");
  process.exit(1);
}

const prisma = new PrismaClient();
const customers = await prisma.customer.findMany({ orderBy: { name: "asc" } });
for (const customer of customers) {
  if (customer.email === target) {
    console.log(`${customer.name}: zaten ${mask(target)}`);
    continue;
  }
  await prisma.customer.update({ where: { id: customer.id }, data: { email: target } });
  await prisma.auditEvent.create({
    data: {
      entity: "CUSTOMER",
      entityId: customer.id,
      action: "EMAIL_UPDATED",
      source: "SCRIPT",
      detailJson: JSON.stringify({ from: mask(customer.email), to: mask(target) }),
    },
  });
  console.log(`${customer.name}: ${mask(customer.email)} -> ${mask(target)}`);
}
await prisma.$disconnect();
